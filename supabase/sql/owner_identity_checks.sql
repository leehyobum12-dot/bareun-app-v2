-- 사장님 신청이 진짜인지 세 가지로 확인한다. supply_places.sql 다음, 화면을 배포하기 직전에 한 번 실행한다.
--
--   1. 국세청: 사업자등록번호, 대표자 이름, 개업일이 서로 맞고 영업 중인지 (Edge Function check-business)
--   2. 전화: 공공데이터에 있던 가게 번호로 관리자가 직접 전화한다. 신청서에 적힌 번호는 믿지 않는다
--   3. 인증 명단: 증명서 사진을 정부가 공개한 인증 명단(pipeline_candidates)과 견준다
--
-- 셋을 모두 마쳐야 승인된다. 화면이 아니라 approve_restaurant가 막는다.
-- 대표자 이름과 개업일은 심사가 끝나면 지운다. 다시 신청하면 확인한 것이 모두 지워지고 처음부터 다시 한다.
-- pipeline_candidates는 수집 저장소(python)가 만들고 매주 고친다.
begin;

-- 1. 확인한 기록. 사장님도 관리자도 표를 직접 읽지 못하고 아래 함수로만 본다
create table public.owner_checks (
  verification_id uuid primary key references public.owner_verifications(id) on delete cascade,
  owner_name text,
  opened_on date,
  nts_result text check (nts_result in ('match', 'mismatch', 'suspended', 'closed')),
  nts_checked_at timestamptz,
  phone_number text,
  phone_from text check (length(phone_from) <= 100),
  phone_checked_at timestamptz,
  cert_from text check (length(cert_from) <= 100),
  cert_checked_at timestamptz
);
comment on table public.owner_checks is '사장님 신청의 진위 확인. 대표자 이름과 개업일은 심사가 끝나면 비운다';
alter table public.owner_checks enable row level security;
revoke all on public.owner_checks from public, anon, authenticated;
grant select on public.owner_checks to service_role;

create function public.wipe_owner_identity()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  update public.owner_checks set owner_name = null, opened_on = null where verification_id = new.id;
  return null;
end; $$;
revoke all on function public.wipe_owner_identity() from public, anon, authenticated;
create trigger tr_wipe_owner_identity after update of status on public.owner_verifications
  for each row when (old.status = 'pending' and new.status <> 'pending') execute function public.wipe_owner_identity();

-- 2. 실제로 있을 수 있는 사업자등록번호인지. 앞 세 자리는 101부터이고 마지막 자리는 나머지로 계산한 값이다
create function public.is_biz_number(p_number text)
returns boolean
language sql
immutable
set search_path to ''
as $$
  select case when d ~ '^\d{10}$' and left(d, 3) >= '101' then right(d, 1)::int = (10 - (
      (select sum(substr(d, i, 1)::int * substr('137137135', i, 1)::int) from generate_series(1, 9) i)
      + substr(d, 9, 1)::int * 5 / 10) % 10) % 10 else false end
    from (select replace(coalesce(p_number, ''), '-', '') as d) x
$$;
revoke all on function public.is_biz_number(text) from public, anon, authenticated;

-- 3. 정부 인증 명단에서 같은 주소(시·군·구, 도로명, 건물 번호)의 가게를 찾는다
create function public.review_list_rows(p_restaurant_id bigint)
returns table (store_name text, road_name text, certs text[], phone text, same_name boolean)
language sql
stable
set search_path to ''
as $$
  select c.store_name, c.road_name, c.certs, c.phone,
         regexp_replace(lower(c.store_name), '[^0-9a-z가-힣]', '', 'g') = regexp_replace(lower(r.store_name), '[^0-9a-z가-힣]', '', 'g')
    from (select s.*, regexp_match(s.road_name, '(\S+(?:로|길))\s*(?:지하\s*)?(\d+(?:-\d+)?)') as road
            from public.restaurants s where s.id = p_restaurant_id) r
    join public.pipeline_candidates c
      on c.province = r.province and coalesce(c.sigungu, c.province) = r.sigungu
     and strpos(c.key, '|' || r.road[1] || '|' || r.road[2] || '|') > 0
$$;
revoke all on function public.review_list_rows(bigint) from public, anon, authenticated;

-- 낸 증명서가 모두 명단에 있는지. 모범음식점은 명단을 받지 못해 늘 사람이 확인한다
create function public.review_unlisted_certs(p_verification_id uuid)
returns text[]
language sql
stable
set search_path to ''
as $$
  select coalesce(array_agg(m.key), '{}')
    from public.owner_verifications v
    cross join (values ('food_safety', '식품안심업소'), ('model_restaurant', null),
                       ('low_sodium', '나트륨줄이기'), ('safe_restaurant', '안심식당')) as m(key, listed)
   where v.id = p_verification_id and v.cert_paths ->> m.key is not null
     and not exists (select 1 from public.review_list_rows(v.restaurant_id) l where l.same_name and m.listed = any (l.certs))
$$;
revoke all on function public.review_unlisted_certs(uuid) from public, anon, authenticated;

-- 4. 믿을 수 있는 전화번호: 이미 공개된 가게의 번호와 인증 명단의 번호.
--    명단에는 000-0000이나 시청 대표 번호처럼 여러 가게에 똑같이 적힌 번호가 있어 뺀다
create function public.review_phones(p_restaurant_id bigint)
returns text[]
language sql
stable
set search_path to ''
as $$
  select coalesce(array_agg(distinct p.phone), '{}')
    from (select r.phone from public.restaurants r where r.id = p_restaurant_id and r.is_verified
          union all
          select l.phone from public.review_list_rows(p_restaurant_id) l where l.same_name) p
   where public.is_store_phone(p.phone) and p.phone <> ''
     and regexp_replace(p.phone, '\D', '', 'g') !~ '(\d)\1{5}|1234567$'
     and (select count(*) from public.pipeline_candidates c where c.phone = p.phone) <= 3
$$;
revoke all on function public.review_phones(bigint) from public, anon, authenticated;

-- 5. 승인하기 전에 남은 확인. 화면과 승인이 같은 답을 쓴다
create function public.review_missing(p_verification_id uuid)
returns text[]
language sql
stable
set search_path to ''
as $$
  select array_remove(array[
      case when c.nts_result is distinct from 'match' then '국세청 조회' end,
      case when c.phone_checked_at is null then '전화 확인' end,
      case when c.cert_checked_at is null and public.review_unlisted_certs(p_verification_id) <> '{}' then '인증 명단 대조' end
    ], null)
    from (select p_verification_id as id) x left join public.owner_checks c on c.verification_id = x.id
$$;
revoke all on function public.review_missing(uuid) from public, anon, authenticated;

-- 6. 심사 화면에 보여 줄 것
create function public.admin_review_checks(p_verification_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v public.owner_verifications;
begin
  if not public.is_admin() then raise exception '관리자만 볼 수 있습니다.'; end if;
  select * into v from public.owner_verifications where id = p_verification_id and status = 'pending';
  if not found then raise exception '이미 처리되었거나 찾을 수 없는 심사 요청입니다.'; end if;
  return (
    select jsonb_build_object(
        'owner_name', c.owner_name, 'opened_on', c.opened_on,
        'nts_result', c.nts_result, 'nts_checked_at', c.nts_checked_at,
        'phones', public.review_phones(v.restaurant_id),
        'phone_number', c.phone_number, 'phone_from', c.phone_from, 'phone_checked_at', c.phone_checked_at,
        'has_certs', exists (select 1 from jsonb_each_text(coalesce(v.cert_paths, '{}')) p where p.value is not null),
        'unlisted', public.review_unlisted_certs(v.id),
        'cert_from', c.cert_from, 'cert_checked_at', c.cert_checked_at,
        'list', (select coalesce(jsonb_agg(to_jsonb(l)), '[]')
                   from (select store_name, road_name, certs, same_name from public.review_list_rows(v.restaurant_id)
                          order by same_name desc, store_name limit 10) l),
        -- 다른 가게에서 이미 승인된 번호면 서류를 빌려 쓴 것일 수 있다
        'same_number', (select coalesce(jsonb_agg(distinct r.store_name), '[]')
                          from public.owner_verifications o join public.restaurants r on r.id = o.restaurant_id
                         where o.status = 'approved' and o.restaurant_id <> v.restaurant_id
                           and replace(o.biz_reg_number, '-', '') = replace(v.biz_reg_number, '-', '')),
        'missing', public.review_missing(v.id))
      from (select 1) x left join public.owner_checks c on c.verification_id = v.id);
end; $$;
revoke all on function public.admin_review_checks(uuid) from public, anon, authenticated;
grant execute on function public.admin_review_checks(uuid) to authenticated;

-- 7. 관리자가 직접 확인한 것을 남긴다. 내가 보던 신청이 그사이 바뀌었으면 받지 않는다
create function public.admin_confirm_review(p_verification_id uuid, p_seen_at timestamptz, p_kind text, p_from text, p_phone text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_restaurant_id bigint;
begin
  if not public.is_admin() then raise exception '관리자만 확인할 수 있습니다.'; end if;
  select restaurant_id into v_restaurant_id from public.owner_verifications
   where id = p_verification_id and status = 'pending' and updated_at = p_seen_at for update;
  if not found then raise exception '그사이 신청 내용이 바뀌었습니다. 바뀐 내용을 다시 확인해 주세요.'; end if;

  p_from := btrim(coalesce(p_from, ''));
  if p_kind = 'phone' then
    if not public.is_store_phone(p_phone) or coalesce(p_phone, '') = '' then raise exception '전화한 번호를 확인해 주세요.'; end if;
    if p_phone = any (public.review_phones(v_restaurant_id)) then p_from := '공공데이터'; end if;
  elsif p_kind is distinct from 'cert' then
    raise exception '알 수 없는 확인입니다.';
  end if;
  if length(p_from) not between 2 and 100 then raise exception '어디에서 확인했는지 적어 주세요.'; end if;

  if p_kind = 'phone' then
    update public.owner_checks set phone_number = p_phone, phone_from = p_from, phone_checked_at = now()
     where verification_id = p_verification_id;
  else
    update public.owner_checks set cert_from = p_from, cert_checked_at = now() where verification_id = p_verification_id;
  end if;
  if not found then raise exception '대표자 이름과 개업일이 없는 신청입니다. 반려하고 다시 신청해 달라고 해 주세요.'; end if;
end; $$;
revoke all on function public.admin_confirm_review(uuid, timestamptz, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_confirm_review(uuid, timestamptz, text, text, text) to authenticated;

-- 8. 국세청 답을 남긴다. 서버 함수만 부른다. 묻는 사이에 다시 제출했으면 버린다
create function public.save_nts_result(p_verification_id uuid, p_seen_at timestamptz, p_result text)
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform 1 from public.owner_verifications
   where id = p_verification_id and status = 'pending' and updated_at = p_seen_at for update;
  if not found then return false; end if;
  update public.owner_checks set nts_result = p_result, nts_checked_at = now() where verification_id = p_verification_id;
  return found;
end; $$;
revoke all on function public.save_nts_result(uuid, timestamptz, text) from public, anon, authenticated;
grant execute on function public.save_nts_result(uuid, timestamptz, text) to service_role;

-- 9. 신청: 번호를 검사하고 대표자 이름과 개업일을 받는다
drop function public.submit_owner_review(bigint, text, text, jsonb, jsonb);
CREATE OR REPLACE FUNCTION public.submit_owner_review(p_restaurant_id bigint, p_biz_reg_number text, p_biz_reg_url text, p_cert_paths jsonb, p_info jsonb,
  p_owner_name text default null, p_opened_on date default null)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := public.get_jwt_uid();
  v_public boolean;
  v_days text[];
  v_id uuid;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  select is_verified into v_public from public.restaurants
   where id = p_restaurant_id and owner_id = v_uid and not is_closed for update;
  if not found then raise exception '내가 신청한 가게가 아닙니다.'; end if;
  if exists (select 1 from public.owner_verifications
              where restaurant_id = p_restaurant_id and owner_id = v_uid and status = 'approved') then
    raise exception '이미 승인된 가게입니다.';
  end if;

  if coalesce(p_biz_reg_number, '') !~ '^\d{3}-?\d{2}-?\d{5}$' then
    raise exception '사업자등록번호 형식이 올바르지 않습니다.';
  end if;
  if not public.is_biz_number(p_biz_reg_number) then
    raise exception '없는 사업자등록번호입니다. 사업자등록증을 보고 다시 적어 주세요.';
  end if;
  p_owner_name := regexp_replace(btrim(coalesce(p_owner_name, '')), '\s+', ' ', 'g');
  if length(p_owner_name) not between 2 and 50 then
    raise exception '대표자 이름을 적어 주세요. 칸이 보이지 않으면 화면을 새로고침해 주세요.';
  end if;
  if p_opened_on is null or p_opened_on < date '1900-01-01' or p_opened_on > (now() at time zone 'Asia/Seoul')::date then
    raise exception '개업일을 사업자등록증에 적힌 대로 적어 주세요.';
  end if;
  -- 서류는 내 폴더에 올린 것만
  if coalesce(p_biz_reg_url, '') !~ ('^' || v_uid || '/biz/[^/]+$')
     or jsonb_typeof(p_cert_paths) is distinct from 'object'
     or exists (select 1 from jsonb_each(p_cert_paths) c
                 where c.key not in ('food_safety', 'model_restaurant', 'low_sodium', 'safe_restaurant')
                    or (c.value <> 'null' and (c.value #>> '{}') !~ ('^' || v_uid || '/certs/[^/]+$'))) then
    raise exception '서류를 다시 올려 주세요.';
  end if;
  if jsonb_typeof(p_info) is distinct from 'object' or length(p_info::text) > 4000
     or (not v_public and coalesce(btrim(p_info ->> 'store_name'), '') = '')
     or not public.is_store_phone(p_info ->> 'phone') then
    raise exception '가게 정보를 확인해 주세요.';
  end if;

  if v_public then
    -- 손님이 이미 보고 있는 가게: 승인할 때까지 화면은 그대로 둔다
    select jsonb_object_agg(key, value) into p_info from jsonb_each(p_info)
     where key in ('biz_type', 'phone', 'business_days', 'open_time', 'close_time', 'closed_days');
  else
    if jsonb_typeof(p_info -> 'business_days') = 'array' then
      v_days := array(select jsonb_array_elements_text(p_info -> 'business_days'));
    end if;
    update public.restaurants set
      store_name = p_info ->> 'store_name', biz_type = p_info ->> 'biz_type', phone = p_info ->> 'phone',
      road_name = p_info ->> 'road_name', lot_num = p_info ->> 'lot_num', si = p_info ->> 'si', emd = p_info ->> 'emd',
      lat = (p_info ->> 'lat')::float8, lng = (p_info ->> 'lng')::float8, business_days = v_days,
      open_time = (p_info ->> 'open_time')::time, close_time = (p_info ->> 'close_time')::time,
      closed_days = p_info ->> 'closed_days', certs = p_info ->> 'certs'
     where id = p_restaurant_id;
    p_info := null;
  end if;

  insert into public.owner_verifications as v
    (restaurant_id, owner_id, biz_reg_number, biz_reg_url, cert_paths, requested_info, status, updated_at)
  values (p_restaurant_id, v_uid, p_biz_reg_number, p_biz_reg_url, p_cert_paths, p_info, 'pending', clock_timestamp())
  on conflict (restaurant_id, owner_id) do update
    set biz_reg_number = excluded.biz_reg_number, biz_reg_url = excluded.biz_reg_url, cert_paths = excluded.cert_paths,
        requested_info = excluded.requested_info, status = 'pending', updated_at = excluded.updated_at
  returning v.id into v_id;

  -- 다시 내면 앞서 확인한 것은 모두 무효다
  delete from public.owner_checks where verification_id = v_id;
  insert into public.owner_checks (verification_id, owner_name, opened_on) values (v_id, p_owner_name, p_opened_on);
end; $function$;
revoke all on function public.submit_owner_review(bigint, text, text, jsonb, jsonb, text, date) from public, anon, authenticated;
grant execute on function public.submit_owner_review(bigint, text, text, jsonb, jsonb, text, date) to authenticated;

-- 10. 승인: 세 가지를 모두 확인해야 한다
CREATE OR REPLACE FUNCTION public.approve_restaurant(p_verification_id uuid, p_seen_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v public.owner_verifications;
  r public.restaurants;
  v_marks text[];
  i jsonb;
  v_missing text[];
begin
  if not public.is_admin() then raise exception '관리자만 승인할 수 있습니다.'; end if;
  select * into r from public.restaurants
   where id = (select restaurant_id from public.owner_verifications where id = p_verification_id) for update;
  select * into v from public.owner_verifications where id = p_verification_id and status = 'pending' for update;
  if v.id is null or r.id is distinct from v.restaurant_id then
    raise exception '이미 처리되었거나 찾을 수 없는 심사 요청입니다.';
  end if;
  if v.updated_at is distinct from p_seen_at then
    raise exception '그사이 신청 내용이 바뀌었습니다. 바뀐 내용을 다시 확인해 주세요.';
  end if;
  if v.biz_reg_url is null then raise exception '사업자등록증이 제출되지 않았습니다.'; end if;
  if r.owner_id is distinct from v.owner_id or r.is_closed then
    raise exception '신청한 사장님의 가게가 아니거나 폐업한 가게입니다.';
  end if;
  v_missing := public.review_missing(v.id);
  if v_missing <> '{}' then
    raise exception '아직 확인하지 않은 것이 있습니다: %', array_to_string(v_missing, ', ');
  end if;

  -- 인증 마크는 증명서를 낸 것만. 공공데이터에 원래 있던 마크는 그대로 둔다
  select array_agg(m.label) into v_marks
    from (values ('food_safety', '식품안심업소'), ('model_restaurant', '모범음식점'),
                 ('low_sodium', '나트륨 줄이기 실천음식점'), ('safe_restaurant', '안심식당')) as m(key, label)
   where v.cert_paths ->> m.key is not null
     and (not r.is_verified or position(m.label in coalesce(r.certs, '')) = 0);

  if not r.is_verified and v_marks is null then
    raise exception '인증 증명서가 없는 새 가게는 승인할 수 없습니다. 반려하고 증명서를 요청해 주세요.';
  end if;

  i := coalesce(v.requested_info, '{}');
  update public.restaurants set
    is_verified = true,
    certs = case when r.is_verified
                 then nullif(concat_ws(',', nullif(btrim(r.certs, '{}'), ''), array_to_string(v_marks, ',')), '')
                 else array_to_string(v_marks, ',') end,
    biz_type = case when i ? 'biz_type' then i ->> 'biz_type' else biz_type end,
    phone = case when i ? 'phone' then i ->> 'phone' else phone end,
    business_days = case when jsonb_typeof(i -> 'business_days') = 'array'
                         then array(select jsonb_array_elements_text(i -> 'business_days')) else business_days end,
    open_time = case when i ? 'open_time' then (i ->> 'open_time')::time else open_time end,
    close_time = case when i ? 'close_time' then (i ->> 'close_time')::time else close_time end,
    closed_days = case when i ? 'closed_days' then i ->> 'closed_days' else closed_days end
   where id = r.id;
  update public.owner_verifications set status = 'approved', updated_at = clock_timestamp() where id = v.id;
  update public.profiles set user_type = 'owner', updated_at = now() where id = v.owner_id and user_type = 'member';
end; $function$;

commit;

notify pgrst, 'reload schema';

-- 되돌리기: owner_review.sql, owner_input_checks.sql, concurrent_actions.sql의 submit_owner_review와 approve_restaurant를 다시 만들고
--   drop trigger tr_wipe_owner_identity on public.owner_verifications;
--   drop function public.submit_owner_review(bigint, text, text, jsonb, jsonb, text, date), public.wipe_owner_identity(),
--     public.save_nts_result(uuid, timestamptz, text), public.admin_confirm_review(uuid, timestamptz, text, text, text),
--     public.admin_review_checks(uuid), public.review_missing(uuid), public.review_phones(bigint),
--     public.review_unlisted_certs(uuid), public.review_list_rows(bigint), public.is_biz_number(text);
--   drop table public.owner_checks;
