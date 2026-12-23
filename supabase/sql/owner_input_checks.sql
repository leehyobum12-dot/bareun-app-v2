-- 사장님이 저장하는 값과 서류를 DB에서도 검사한다. local_picks.sql 다음에 한 번 실행한다.
--
-- 화면의 검사는 앱을 거치지 않으면 건너뛸 수 있다. 같은 기준을 DB에도 둔다.
-- 바뀐 칸만 검사하므로 이미 저장된 값 때문에 다른 칸을 못 고치는 일은 없다.
begin;

-- 1. 가게 정보에 넣을 수 있는 값. src/domains/owner/schemas/storeSchemas.js와 같은 기준이다
create function public.is_store_phone(p_phone text)
returns boolean
language sql
immutable
set search_path to ''
as $$
  -- 지역번호·휴대폰 | 0507 같은 안심번호 | 1588 같은 대표번호
  select coalesce(p_phone, '') ~ '^(0\d{1,2}-?\d{3,4}-?\d{4}|050\d-?\d{3,4}-?\d{4}|1[568]\d{2}-?\d{4})?$'
$$;

create function public.guard_store_values()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  o public.restaurants; -- 새로 만들 때는 모두 비어 있어 넣은 값을 전부 검사한다
begin
  if tg_op = 'UPDATE' then o := old; end if;

  if new.phone is distinct from o.phone and not public.is_store_phone(new.phone) then
    raise exception '연락처 형식이 올바르지 않습니다. (예: 064-123-4567)';
  end if;
  if new.main_menu is distinct from o.main_menu then
    if length(new.main_menu) > 40 then raise exception '대표 메뉴는 40자 이내로 입력해 주세요.'; end if;
    perform public.assert_plain_words(new.main_menu);
  end if;
  if new.closed_days is distinct from o.closed_days then
    if length(new.closed_days) > 100 then raise exception '휴무일 안내는 100자 이내로 입력해 주세요.'; end if;
    perform public.assert_plain_words(new.closed_days);
  end if;
  if (new.open_time, new.close_time) is distinct from (o.open_time, o.close_time)
     and (new.open_time is null) <> (new.close_time is null) then
    raise exception '여는 시간과 닫는 시간을 함께 적어 주세요.';
  end if;
  if new.avoid_tags is distinct from o.avoid_tags
     and not coalesce(new.avoid_tags, '{}') <@ array['자극적', '고지방', '고나트륨', '가공육', '단순당'] then
    raise exception '음식 특징을 다시 골라 주세요.';
  end if;
  if new.business_days is distinct from o.business_days
     and (cardinality(new.business_days) > 7 or length(array_to_string(new.business_days, '')) > 30) then
    raise exception '영업하는 요일을 다시 골라 주세요.';
  end if;
  if (new.road_name, new.lot_num, new.si, new.emd, new.region) is distinct from (o.road_name, o.lot_num, o.si, o.emd, o.region)
     and (coalesce(btrim(new.road_name), '') = '' or length(new.road_name) > 200 or length(new.lot_num) > 200
          or length(new.si) > 40 or length(new.emd) > 40 or length(new.region) > 80) then
    raise exception '주소를 다시 검색해 주세요.';
  end if;
  -- 우리나라 밖의 위치는 받지 않는다. 있던 위치를 비우는 것도 막는다
  if (new.lat, new.lng) is distinct from (o.lat, o.lng)
     and not coalesce(new.lat between 33 and 39 and new.lng between 124 and 132, tg_op = 'INSERT' and new.lat is null and new.lng is null) then
    raise exception '가게 위치를 확인해 주세요. 주소를 다시 검색해 주세요.';
  end if;
  if tg_op = 'INSERT' and (coalesce(btrim(new.store_name), '') = '' or length(new.store_name) > 40
     or length(new.biz_type) > 40 or length(new.certs) > 100) then
    raise exception '가게 정보를 확인해 주세요.';
  end if;
  return new;
end; $$;

-- 앱에서 온 직접 저장만 검사한다. 관리자 고치기와 승인은 각자의 DB 함수가 검사한다
create trigger tr_guard_store_values before insert or update on public.restaurants
  for each row when (current_user in ('authenticated', 'anon')) execute function public.guard_store_values();

-- 2. 폐업한 가게는 사장님도 고칠 수 없다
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
  if old.is_closed then raise exception '폐업한 가게는 고칠 수 없습니다.'; end if;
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

-- 3. 심사 신청의 전화번호도 같은 기준으로. 0507 안심번호와 대표번호를 받는다.
--    함수의 나머지는 그대로 두려고 검사하는 줄만 바꾼다. 그 줄이 없으면 멈춘다
do $do$
declare
  v_def text := pg_get_functiondef('public.submit_owner_review(bigint, text, text, jsonb, jsonb)'::regprocedure);
  v_old constant text := $q$coalesce(p_info ->> 'phone', '') !~ '^(0\d{1,2}-?\d{3,4}-?\d{4})?$'$q$;
begin
  if position(v_old in v_def) = 0 then raise exception 'submit_owner_review의 전화번호 검사를 찾지 못했습니다.'; end if;
  execute replace(v_def, v_old, $q$not public.is_store_phone(p_info ->> 'phone')$q$);
end $do$;

-- 4. 인증 증명서가 하나도 없는 새 가게는 승인할 수 없다. 앱은 인증받은 식당만 보여 준다고 약속한다
do $do$
declare
  v_def text := pg_get_functiondef('public.approve_restaurant(uuid, timestamptz)'::regprocedure);
  v_old constant text := $q$  i := coalesce(v.requested_info, '{}');$q$;
begin
  if position(v_old in v_def) = 0 then raise exception 'approve_restaurant에서 넣을 자리를 찾지 못했습니다.'; end if;
  execute replace(v_def, v_old, $q$  if not r.is_verified and v_marks is null then
    raise exception '인증 증명서가 없는 새 가게는 승인할 수 없습니다. 반려하고 증명서를 요청해 주세요.';
  end if;

$q$ || v_old);
end $do$;

-- 5. 서류 파일은 한 사람이 15개까지. 한 번 신청에 최대 5개이고, 다시 낼 때는 새 파일을 올린 뒤 예전 것을 지운다
create function public.can_add_review_doc()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select count(*) < 15 from storage.objects
   where bucket_id = 'business_docs' and name like public.get_jwt_uid()::text || '/%'
$$;

drop policy business_docs_insert on storage.objects;
create policy business_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'business_docs'
    and name ~ '^[0-9a-f-]+/(biz|certs)/[^/]+$'
    and (storage.foldername(name))[1] = (select public.get_jwt_uid())::text
    and public.can_add_review_doc());

-- 6. 서류를 내지 않고 가게만 붙잡아 두면 진짜 사장님이 신청할 수 없다. 7일이 지나면 놓아준다
create function public.release_idle_claims()
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  with idle as (
    delete from public.owner_verifications v using public.restaurants r
     where r.id = v.restaurant_id and r.owner_id = v.owner_id and r.is_verified and not r.is_closed
       and v.status = 'pending' and v.biz_reg_url is null and v.updated_at < now() - interval '7 days'
    returning v.restaurant_id, v.owner_id
  )
  update public.restaurants r set owner_id = null from idle where r.id = idle.restaurant_id and r.owner_id = idle.owner_id;
end; $$;

select cron.schedule('release-idle-claims', '20 19 * * *', 'select public.release_idle_claims()');

revoke all on function public.is_store_phone(text) from public, anon, authenticated;
revoke all on function public.guard_store_values() from public, anon, authenticated;
revoke all on function public.release_idle_claims() from public, anon, authenticated;
revoke all on function public.can_add_review_doc() from public, anon, authenticated;
grant execute on function public.can_add_review_doc() to authenticated; -- 저장소 정책이 부른다

commit;

notify pgrst, 'reload schema';
