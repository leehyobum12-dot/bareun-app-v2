-- 밥 일기에 먹은 메뉴와 가격, 회원이 올린 사진을 더한다. store_photos.sql 다음에 한 번 실행한다.
-- 순서: 이 파일 → delete-account 함수 배포(탈퇴할 때 사진도 지운다) → 앱 배포.
-- 예전 앱은 메뉴를 보내지 않으므로 그대로 돌고, 이미 적어 둔 메뉴도 지우지 않는다.
--
-- 가격은 적은 날의 값을 함께 남긴다. 나중에 가게의 가격이 바뀌어도 일기는 바뀌지 않는다.
-- 메뉴와 사진도 느낌, 메모처럼 회원 본인만 본다 (사장님, 관리자 화면, 통계, 가게 상세에 내보내지 않는다).
-- 사진은 가족과 일행의 얼굴이 담길 수 있어 공개하지 않는 보관함에 두고, 관리자에게도 여는 규칙을 만들지 않는다.
begin;

alter table public.store_visits
  add column menus jsonb check (jsonb_typeof(menus) = 'array');

-- 1. 사진 보관함. 파일 이름은 '회원 번호/기록 번호_종류_임의의 번호.jpg'이고, 어느 기록의 무슨 사진인지는 이름으로만 안다.
--    종류는 people(함께한 사람)과 food(음식과 메뉴)이고 종류마다 4장까지 올린다.
--    앱이 긴 쪽 1280px의 JPEG로 줄여서 올린다. 무료 요금제의 파일 한도가 1GB라 한 사람이 200장까지 올린다
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visit_photos', 'visit_photos', false, 2097152, '{image/jpeg}');

create function public.can_add_visit_photo(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- 모양을 먼저 확인해야 숫자로 바꿀 때 오류가 나지 않는다
  select case when p_name ~ '^[0-9a-f-]{36}/[0-9]{1,18}_(people|food)_[0-9a-f-]{36}\.jpg$' and split_part(p_name, '/', 1) = public.get_jwt_uid()::text then
    exists (select 1 from public.store_visits v
             where v.user_id = public.get_jwt_uid() and v.id = split_part(split_part(p_name, '/', 2), '_', 1)::bigint)
    and (select count(*) < 200 and count(*) filter (where starts_with(o.name, substring(p_name from '^.*_'))) < 4
           from storage.objects o where o.bucket_id = 'visit_photos' and o.name like split_part(p_name, '/', 1) || '/%')
  else false end
$$;

create policy visit_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'visit_photos' and (storage.foldername(name))[1] = (select public.get_jwt_uid())::text);
create policy visit_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'visit_photos' and public.can_add_visit_photo(name));
create policy visit_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'visit_photos' and (storage.foldername(name))[1] = (select public.get_jwt_uid())::text);

-- 2. 내 일기 한 줄씩. 아래의 두 함수만 부른다. nth는 그 식당에 몇 번째 간 날인지
create function public.my_diary_entries()
returns table (id bigint, visited_on date, photo_count bigint, entry jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select public.get_jwt_uid() as id),
  photos as (
    select split_part(split_part(o.name, '/', 2), '_', 1) as visit, count(*) as n, jsonb_agg(o.name order by o.created_at, o.name) as names
      from storage.objects o where o.bucket_id = 'visit_photos' and o.name like (select me.id::text from me) || '/%'
     group by 1
  )
  select v.id, v.visited_on, coalesce(p.n, 0),
         jsonb_build_object('id', v.id, 'on', v.visited_on, 'nth', row_number() over (partition by v.restaurant_id order by v.visited_on),
           'feeling', v.feeling, 'memo', v.memo, 'menus', coalesce(v.menus, '[]'), 'photos', coalesce(p.names, '[]'),
           'store', jsonb_build_object('id', r.id, 'store_name', r.store_name, 'main_menu', r.main_menu, 'biz_type', r.biz_type,
             'si', r.si, 'region', r.region, 'road_name', r.road_name, 'lot_num', r.lot_num, 'emd', r.emd,
             'shown', coalesce(r.is_verified, false) and not coalesce(r.is_closed, false)))
    from public.store_visits v join public.restaurants r on r.id = v.restaurant_id left join photos p on p.visit = v.id::text
   where v.user_id = (select me.id from me);
$$;

-- 3. 한 달 일기. visit_diary.sql의 my_diary에 menus와 photos를 더했다
create or replace function public.my_diary(p_month date default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with days as (select (now() at time zone 'Asia/Seoul')::date as today),
  span as (select date_trunc('month', coalesce(p_month, today)::timestamp)::date as first from days),
  mine as (select * from public.my_diary_entries())
  select jsonb_build_object(
    'entries', (select coalesce(jsonb_agg(entry order by visited_on desc, id desc), '[]') from mine
                 where visited_on >= (select first from span) and visited_on < (select first + interval '1 month' from span)),
    'oldest', (select min(visited_on) from mine),
    'today', (select today from days));
$$;

-- 4. 사진이 있는 일기 전부. 사진 모아 보기가 쓴다
create function public.my_photo_diary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(entry order by visited_on desc, id desc), '[]') from public.my_diary_entries() where photo_count > 0;
$$;

-- 5. 일기 적기. p_menus는 [{ name, price }]이고 가격은 몰라도 된다. 빈 목록이면 지우고, 보내지 않으면(예전 앱) 그대로 둔다
drop function public.write_diary(bigint, text, text);
create function public.write_diary(p_id bigint, p_feeling text, p_memo text, p_menus jsonb default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
  v_memo text := nullif(btrim(regexp_replace(coalesce(p_memo, ''), '\s+', ' ', 'g')), '');
  v_menus jsonb := '[]';
  v_menu jsonb;
  v_name text;
  v_price text;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if char_length(v_memo) > 100 then raise exception '한 줄은 100자까지 적을 수 있어요.'; end if;
  if p_feeling not in ('again', 'fine', 'meh') then raise exception '느낌을 다시 골라 주세요.'; end if;
  if p_menus is not null then
    if jsonb_typeof(p_menus) <> 'array' then raise exception '메뉴를 다시 골라 주세요.'; end if;
    if jsonb_array_length(p_menus) > 10 then raise exception '메뉴는 10개까지 적을 수 있어요.'; end if;
    for v_menu in select value from jsonb_array_elements(p_menus) loop
      v_name := btrim(regexp_replace(coalesce(v_menu ->> 'name', ''), '\s+', ' ', 'g'));
      v_price := v_menu ->> 'price';
      if char_length(v_name) not between 1 and 60 then raise exception '메뉴를 다시 골라 주세요.'; end if;
      if v_price !~ '^[0-9]{1,6}$' then raise exception '가격을 다시 확인해 주세요.'; end if;
      v_menus := v_menus || jsonb_build_object('name', v_name, 'price', v_price::integer);
    end loop;
  end if;
  update public.store_visits
     set feeling = p_feeling, memo = v_memo, menus = case when p_menus is null then menus else nullif(v_menus, '[]') end
   where id = p_id and user_id = v_uid;
  if not found then raise exception '기록을 찾을 수 없습니다.'; end if;
end;
$$;

-- 6. 기록 지우기. 사진 파일은 DB에서 지울 수 없어 앱이 먼저 지운다. 사진이 남은 채 기록만 사라지면 회원이 다시 찾아 지울 수 없으므로 멈춘다
create or replace function public.remove_visit(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'visit_photos' and starts_with(name, public.get_jwt_uid() || '/' || p_id || '_')) then
    raise exception '사진을 지우지 못했습니다. 앱을 닫았다가 다시 열고 지워 주세요.';
  end if;
  delete from public.store_visits where id = p_id and user_id = public.get_jwt_uid();
end;
$$;

-- 7. 권한
revoke all on function public.can_add_visit_photo(text), public.my_diary_entries(), public.my_photo_diary(), public.write_diary(bigint, text, text, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.can_add_visit_photo(text), public.my_photo_diary(), public.write_diary(bigint, text, text, jsonb) to authenticated;

select public.accept_security();

commit;

notify pgrst, 'reload schema';

-- 되돌리기 (적어 둔 메뉴와 가격도 지워진다):
--   대시보드의 Storage에서 visit_photos 보관함을 비우고 지운 뒤
--   drop policy visit_photos_select on storage.objects; drop policy visit_photos_insert on storage.objects; drop policy visit_photos_delete on storage.objects;
--   drop function public.write_diary(bigint, text, text, jsonb), public.my_photo_diary(), public.can_add_visit_photo(text);
--   visit_diary.sql의 my_diary(create or replace로 바꿔)와 write_diary, 3번 권한, member_stamps.sql의 remove_visit(create or replace로 바꿔)를 다시 실행한 뒤
--   drop function public.my_diary_entries(); alter table public.store_visits drop column menus;
