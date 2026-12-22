-- 사장님 심사 강화. 화면을 배포하기 직전에 한 번 실행한다.
--
-- 막는 것
--   1. 심사 전에 남의 가게를 폐업 처리하거나 전화번호·예약 주소·영업시간을 바꾸는 것
--   2. 승인된 사장님이 증명서 없이 가게 이름·인증 마크를 바꾸거나 나트륨을 '실측'으로 표시하는 것
--   3. 심사 중에 신청 대상이나 서류를 바꿔치기해, 관리자가 본 것과 다른 내용이 승인되는 것
--   4. 한 사람이 여러 가게를 한꺼번에 선점하는 것
begin;

-- 공개된 가게의 새 전화번호·영업시간은 여기에 적어 두었다가 승인할 때 가게에 옮긴다
alter table public.owner_verifications add column requested_info jsonb;

-- 1. 권한: 앱은 정해진 칸만 쓸 수 있다. 심사 기록은 아래 함수로만 바뀐다
revoke all on public.owner_verifications from anon, authenticated;
grant select on public.owner_verifications to authenticated;
drop policy if exists verifications_insert on public.owner_verifications;
drop policy if exists verifications_update on public.owner_verifications;
drop policy if exists verifications_delete on public.owner_verifications;

revoke insert, update, delete, truncate, references, trigger on public.restaurants from authenticated;
grant insert (
  owner_id, store_name, biz_type, phone, road_name, lot_num, si, emd, lat, lng,
  business_days, open_time, close_time, closed_days, certs
) on public.restaurants to authenticated;
grant update (
  phone, business_days, open_time, close_time, closed_days,
  road_name, lot_num, region, si, emd, lat, lng,
  main_menu, est_sodium_mg, avoid_tags
) on public.restaurants to authenticated;

-- 2. 직접 수정은 승인된 가게만
create or replace function public.guard_restaurant_owner_update()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  -- 앱에서 온 직접 수정만 검사한다. 승인·연동 해제 같은 DB 함수와 서버 작업은 current_user가 달라 통과한다
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if not exists (
    select 1 from public.owner_verifications v
     where v.restaurant_id = old.id and v.owner_id = public.get_jwt_uid() and v.status = 'approved'
  ) then
    raise exception '승인된 뒤에 수정할 수 있습니다.';
  end if;
  if new.est_sodium_mg <= 0 or new.est_sodium_mg > 20000 then
    raise exception '나트륨 함량은 1~20,000 사이의 숫자로 입력해 주세요.';
  end if;
  -- 사장님이 적은 값은 실측이 아니라 추정으로 보여 준다
  if new.est_sodium_mg is distinct from old.est_sodium_mg or new.main_menu is distinct from old.main_menu then
    new.is_measurable := false;
  end if;
  return new;
end; $$;

-- 3. 심사가 끝나지 않은 가게는 한 사람에 하나만
create function public.check_open_application(p_uid uuid, p_except bigint)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('owner:' || p_uid::text, 0)); -- 동시에 눌러도 한 건만
  if exists (
    select 1 from public.restaurants r
     where r.owner_id = p_uid and not r.is_closed and r.id is distinct from p_except
       and not exists (select 1 from public.owner_verifications v
                        where v.restaurant_id = r.id and v.owner_id = p_uid and v.status = 'approved')
  ) then
    raise exception '심사 중인 가게가 있습니다. 심사를 마치거나 연동을 취소한 뒤 다시 시도해 주세요.';
  end if;
end; $$;

create function public.limit_owner_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if public.get_jwt_uid() is not null and new.owner_id is not null then
    perform public.check_open_application(new.owner_id, null);
  end if;
  return new;
end; $$;
create trigger tr_limit_owner_insert before insert on public.restaurants
  for each row execute function public.limit_owner_insert();

create or replace function public.claim_restaurant(p_restaurant_id bigint)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  perform public.check_open_application(v_uid, p_restaurant_id);

  if not exists (select 1 from public.restaurants where id = p_restaurant_id and owner_id = v_uid) then
    update public.restaurants set owner_id = v_uid
     where id = p_restaurant_id and owner_id is null and is_closed = false and is_verified = true;
    if not found then raise exception '이미 다른 사장님이 연동했거나 존재하지 않는 가게입니다.'; end if;
  end if;

  -- 반려된 심사는 다시 열고, 승인된 심사는 건드리지 않는다
  insert into public.owner_verifications (restaurant_id, owner_id, biz_reg_number, status)
  values (p_restaurant_id, v_uid, '미입력(사업자번호확인필요)', 'pending')
  on conflict (restaurant_id, owner_id) do update
    set status = 'pending', updated_at = clock_timestamp()
    where public.owner_verifications.status = 'rejected';
end; $$;

-- 4. 서류 제출. 대상 가게와 서류를 한 번에 적는다
create function public.submit_owner_review(
  p_restaurant_id bigint, p_biz_reg_number text, p_biz_reg_url text, p_cert_paths jsonb, p_info jsonb
) returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := public.get_jwt_uid();
  v_public boolean;
  v_days text[];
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
     or coalesce(p_info ->> 'phone', '') !~ '^(0\d{1,2}-?\d{3,4}-?\d{4})?$' then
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
        requested_info = excluded.requested_info, status = 'pending', updated_at = excluded.updated_at;
end; $$;

-- 5. 승인: 관리자가 화면에서 본 시점(p_seen_at) 뒤로 바뀐 것이 있으면 승인하지 않는다
drop function public.approve_restaurant(uuid);
create function public.approve_restaurant(p_verification_id uuid, p_seen_at timestamptz)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v public.owner_verifications;
  r public.restaurants;
  v_marks text[];
  i jsonb;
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

  -- 인증 마크는 증명서를 낸 것만. 공공데이터에 원래 있던 마크는 그대로 둔다
  select array_agg(m.label) into v_marks
    from (values ('food_safety', '식품안심업소'), ('model_restaurant', '모범음식점'),
                 ('low_sodium', '나트륨 줄이기 실천음식점'), ('safe_restaurant', '안심식당')) as m(key, label)
   where v.cert_paths ->> m.key is not null
     and (not r.is_verified or position(m.label in coalesce(r.certs, '')) = 0);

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
end; $$;

-- 6. 폐업·연동 해제는 승인된 사장님만. 심사 중에는 연동 취소(cancel_claim)를 쓴다
create or replace function public.disconnect_store(p_store_id bigint, p_action text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if not exists (select 1 from public.owner_verifications
                  where restaurant_id = p_store_id and owner_id = v_uid and status = 'approved') then
    raise exception '승인된 가게만 처리할 수 있습니다.';
  end if;
  if p_action = 'unlink' then
    update public.restaurants set owner_id = null where id = p_store_id and owner_id = v_uid;
    if found then
      delete from public.owner_verifications where restaurant_id = p_store_id and owner_id = v_uid;
    end if;
  elsif p_action = 'close' then
    update public.restaurants set is_closed = true where id = p_store_id and owner_id = v_uid;
  else raise exception '허용되지 않는 작업입니다: %', p_action; end if;
  if not exists (select 1 from public.restaurants where owner_id = v_uid and is_closed = false) then
    update public.profiles set user_type = 'member', updated_at = now() where id = v_uid and user_type = 'owner';
  end if;
end; $$;

revoke all on function public.check_open_application(uuid, bigint), public.limit_owner_insert(),
  public.submit_owner_review(bigint, text, text, jsonb, jsonb),
  public.approve_restaurant(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.submit_owner_review(bigint, text, text, jsonb, jsonb),
  public.approve_restaurant(uuid, timestamptz) to authenticated;

-- 7. 서류 파일: 사진만 10MB까지. 심사에 낸 파일은 바꾸거나 지울 수 없다
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
 where id = 'business_docs';

drop policy if exists business_docs_access on storage.objects;
create policy business_docs_select on storage.objects for select to authenticated
  using (bucket_id = 'business_docs'
         and ((storage.foldername(name))[1] = (select public.get_jwt_uid())::text or (select public.is_admin())));
create policy business_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'business_docs' and name ~ '^[0-9a-f-]+/(biz|certs)/[^/]+$'
              and (storage.foldername(name))[1] = (select public.get_jwt_uid())::text);
create policy business_docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'business_docs' and (storage.foldername(name))[1] = (select public.get_jwt_uid())::text
         and not exists (
           select 1 from public.owner_verifications v
            where v.owner_id = (select public.get_jwt_uid()) and v.status <> 'rejected'
              and (v.biz_reg_url = objects.name
                   or exists (select 1 from jsonb_each_text(coalesce(v.cert_paths, '{}')) c where c.value = objects.name))));

commit;

notify pgrst, 'reload schema';
