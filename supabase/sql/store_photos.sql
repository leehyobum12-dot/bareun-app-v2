-- 식당 상세에 한국관광공사 사진을 보여 준다. hour_tips.sql 다음에 한 번 실행한다. 앱보다 먼저여도 나중이어도 된다.
--
-- 사진 파일은 가져오지 않고 관광공사 서버의 주소만 적는다. 공공누리 3유형은 변경 금지라 앱은 자르거나 덮지 않고 통째로 보여 주고,
-- 1·3유형 모두 출처를 적는다. 사진만 내려 달라는 요청이 오면 photo_off를 켠다(다시 채워도 보이지 않는다).
begin;

alter table public.store_facts
  add column photo text,
  add column photo_license text,
  add column photo_off boolean not null default false;

-- 1. store_facts.sql의 fill_store_facts에 사진을 더했다
create or replace function public.fill_store_facts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  create temp table found on commit drop as
  -- 번호로 찾는 것과 이름·주소로 찾는 것을 or로 묶으면 모든 짝을 하나씩 견줘 몇 분이 걸린다
  with pair as (
    select c.key, r.id from public.pipeline_candidates c join public.restaurants r on r.id = c.restaurant_id
    union all
    select c.key, r.id from public.pipeline_candidates c join public.restaurants r on r.store_name = c.store_name and r.road_name = c.road_name
     where c.restaurant_id is null
  )
  select distinct on (r.id) r.id,
         nullif(btrim(c.tour ->> 'hours'), '') as hours, nullif(btrim(c.tour ->> 'closed_days'), '') as closed_days,
         -- 관광공사 서버의 사진 중 이용 조건(공공누리 1·3유형)이 적힌 것만 쓴다. 파일은 옮기거나 고치지 않고 주소만 적는다
         case when c.tour ->> 'photo' ~ '^https?://tong\.visitkorea\.or\.kr/[^\s"<>]+$' and c.tour ->> 'photo_license' in ('Type1', 'Type3')
              then regexp_replace(c.tour ->> 'photo', '^http:', 'https:') end as photo,
         c.tour ->> 'photo_license' as photo_license,
         p.prices, case when p.prices is not null then (to_jsonb(c) ->> 'price_date')::date end as price_date,
         public.menu_line(regexp_split_to_array(coalesce(c.tour ->> 'main_menu', ''), ',(?![^(]*\))')
           || array(select jsonb_array_elements_text(case when jsonb_typeof(c.tour -> 'menus') = 'array' then c.tour -> 'menus' else '[]' end))
           || array(select x ->> 'name' from jsonb_array_elements(p.prices) x)) as menu
    from pair
    join public.pipeline_candidates c on c.key = pair.key
    join public.restaurants r on r.id = pair.id
    cross join lateral (
      -- 수집 저장소가 prices 칸을 만들기 전에도 돌게 한다
      select jsonb_agg(jsonb_build_object('name', btrim(x ->> 'name'), 'price', (x ->> 'price')::integer) order by n) as prices
        from jsonb_array_elements(case when jsonb_typeof(to_jsonb(c) -> 'prices') = 'array' then to_jsonb(c) -> 'prices' else '[]' end) with ordinality e (x, n)
       where btrim(x ->> 'name') <> '' and x ->> 'price' ~ '^[1-9]\d{2,5}$'
    ) p
   where (c.tour is not null or p.prices is not null) and not coalesce(r.is_closed, false)
   order by r.id, (c.tour is not null) desc, c.key;

  with saved as (
    insert into public.store_facts as f (restaurant_id, hours, closed_days, prices, price_date, photo, photo_license, filled_menu)
    select n.id, n.hours, n.closed_days, n.prices, n.price_date, n.photo, case when n.photo is not null then n.photo_license end, case when coalesce(btrim(r.main_menu), '') in ('', '-') then n.menu end
      from found n join public.restaurants r on r.id = n.id
     where coalesce(n.hours, n.closed_days, n.prices::text, n.menu, n.photo) is not null
    on conflict (restaurant_id) do update
      set hours = excluded.hours, closed_days = excluded.closed_days, prices = excluded.prices, price_date = excluded.price_date,
          photo = excluded.photo, photo_license = excluded.photo_license,
          filled_menu = coalesce(excluded.filled_menu, f.filled_menu), updated_at = now()
    where not f.off and (f.hours, f.closed_days, f.prices, f.price_date, f.photo, f.photo_license)
                        is distinct from (excluded.hours, excluded.closed_days, excluded.prices, excluded.price_date, excluded.photo, excluded.photo_license)
       or not f.off and f.filled_menu is null and excluded.filled_menu is not null
    returning restaurant_id
  )
  select count(*) into v_count from saved;

  update public.restaurants r set main_menu = f.filled_menu
    from public.store_facts f
   where f.restaurant_id = r.id and not f.off and f.filled_menu is not null and coalesce(btrim(r.main_menu), '') in ('', '-');
  drop table found;
  return v_count;
end;
$$;

-- 2. 손님이 보는 것. hour_tips.sql의 store_board에 photo, photo_license를 더했다
create or replace function public.store_board(p_store bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'today', (select jsonb_build_object('status', t.status, 'from', t.from_day, 'to', t.to_day, 'note', t.note) from public.store_today t
               where t.restaurant_id = r.id and t.to_day >= (now() at time zone 'Asia/Seoul')::date),
    'news', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', n.created_at) order by n.created_at desc), '[]')
               from (select * from public.store_news where restaurant_id = r.id and not hidden and created_at > now() - interval '60 days'
                      order by created_at desc limit 3) n),
    'facts', case when f.off then '{"off": true}' else jsonb_build_object(
                'hours', case when r.open_time is null then f.hours end,
                'closed_days', case when r.open_time is null and coalesce(btrim(r.closed_days), '') = '' then f.closed_days end,
                'prices', f.prices, 'price_date', f.price_date,
                'photo', case when not f.photo_off then f.photo end, 'photo_license', case when not f.photo_off then f.photo_license end,
                'tips', public.menu_tips_of(r.id),
                'my_tips', (select jsonb_agg(jsonb_build_object('name', m.name, 'price', m.price) order by m.id)
                              from public.menu_tips m where m.restaurant_id = r.id and m.user_id = public.get_jwt_uid()),
                'hour_tips', public.hour_tips_of(r.id),
                'hour_oks', jsonb_build_object('hours', public.hour_oks(r.id, 'hours', f.hours), 'closed', public.hour_oks(r.id, 'closed', f.closed_days)),
                'my_hours', (select jsonb_object_agg(h.kind, h.value) from public.hour_tips h where h.restaurant_id = r.id and h.user_id = public.get_jwt_uid())) end)
    from public.restaurants r left join public.store_facts f on f.restaurant_id = r.id
   where r.id = p_store and r.is_verified and not r.is_closed;
$$;

select public.accept_security();

commit;

notify pgrst, 'reload schema';

-- 처음 한 번은 바로 채운다(그 뒤로는 store-facts 예약 작업이 매일 밤 채운다):
--   select public.fill_store_facts();

-- 되돌리기:
--   hour_tips.sql의 store_board와 store_facts.sql의 fill_store_facts(create or replace로 바꿔)를 다시 실행한 뒤
--   alter table public.store_facts drop column photo, drop column photo_license, drop column photo_off;
