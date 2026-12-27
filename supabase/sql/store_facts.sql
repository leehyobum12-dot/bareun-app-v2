-- 공공 자료의 대표 메뉴, 가격, 영업시간을 식당에 붙인다. admin_auto_checks.sql 다음에 한 번 실행한다. 앱보다 먼저여도 나중이어도 된다.
--
-- 자료는 수집 저장소(python)가 pipeline_candidates에 모아 둔다. tour는 한국관광공사 관광정보, prices는 행정안전부 착한가격업소다.
-- 사장님이나 관리자가 적은 값이 늘 먼저다. 대표 메뉴는 비어 있을 때만 채우고, 영업시간과 휴무는 식당 칸이 비어 있을 때만 보여 준다.
begin;

create table public.store_facts (
  restaurant_id bigint primary key references public.restaurants (id) on delete cascade,
  hours text,           -- '11:00~21:00 (마지막 주문 20:00)'처럼 자료에 적힌 글 그대로. 줄은 앱에서 나눈다
  closed_days text,
  prices jsonb,         -- [{"name": "칼국수", "price": 7000}]
  price_date date,      -- 가격 자료의 기준일
  filled_menu text,     -- 우리가 채운 대표 메뉴. 되돌릴 때 사람이 고친 것과 구분한다
  off boolean not null default false,  -- 사장님이 내려 달라고 하면 켠다. 다시 채우지 않고 보여 주지도 않는다
  updated_at timestamptz not null default now()
);
alter table public.store_facts enable row level security;
revoke all on public.store_facts from public, anon, authenticated;

-- 1. 메뉴 이름들을 앞에서부터 40자까지 잇는다(사장님 화면의 대표 메뉴와 같은 길이). '등'은 떼고, 쉼표에서 잘못 나뉘어 괄호가 맞지 않는 것은 뺀다
create function public.menu_line(p_names text[])
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_name text;
  v_line text;
begin
  foreach v_name in array coalesce(p_names, '{}') loop
    v_name := btrim(regexp_replace(regexp_replace(coalesce(v_name, ''), '\s+', ' ', 'g'), '\s등\s*$', ''));
    continue when v_name = '' or v_name ~ '[<>]' or length(replace(v_name, '(', '')) <> length(replace(v_name, ')', ''))
      or v_name = any (string_to_array(coalesce(v_line, ''), ', '));
    continue when length(concat_ws(', ', v_line, v_name)) > 40;
    v_line := concat_ws(', ', v_line, v_name);
  end loop;
  return v_line;
end;
$$;

-- 2. 후보 표에서 채운다. 바뀐 것만 고치고 고친 식당 수를 돌려준다. 자료에서 사라진 식당은 그대로 둔다
create function public.fill_store_facts()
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
    insert into public.store_facts as f (restaurant_id, hours, closed_days, prices, price_date, filled_menu)
    select n.id, n.hours, n.closed_days, n.prices, n.price_date, case when coalesce(btrim(r.main_menu), '') in ('', '-') then n.menu end
      from found n join public.restaurants r on r.id = n.id
     where coalesce(n.hours, n.closed_days, n.prices::text, n.menu) is not null
    on conflict (restaurant_id) do update
      set hours = excluded.hours, closed_days = excluded.closed_days, prices = excluded.prices, price_date = excluded.price_date,
          filled_menu = coalesce(excluded.filled_menu, f.filled_menu), updated_at = now()
    where not f.off and (f.hours, f.closed_days, f.prices, f.price_date) is distinct from (excluded.hours, excluded.closed_days, excluded.prices, excluded.price_date)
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

-- 3. 손님이 보는 것. owner_desk.sql의 store_board에 facts만 더했다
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
    'facts', (select jsonb_build_object(
                'hours', case when r.open_time is null then f.hours end,
                'closed_days', case when r.open_time is null and coalesce(btrim(r.closed_days), '') = '' then f.closed_days end,
                'prices', f.prices, 'price_date', f.price_date)
                from public.store_facts f where f.restaurant_id = r.id and not f.off))
    from public.restaurants r where r.id = p_store and r.is_verified and not r.is_closed;
$$;

-- 4. 권한. 채우기는 DB 안에서만 부른다
revoke all on function public.menu_line(text[]), public.fill_store_facts() from public, anon, authenticated, service_role;

-- 5. 매일 밤 11시 30분(한국 시간). 수집이 끝난 뒤 새로 들어온 것만 채운다
select cron.schedule('store-facts', '30 14 * * *', 'select public.fill_store_facts()');

select public.accept_security();

commit;

-- 되돌리기:
--   select cron.unschedule('store-facts');
--   update public.restaurants r set main_menu = null from public.store_facts f where f.restaurant_id = r.id and r.main_menu = f.filled_menu;
--   owner_desk.sql의 store_board를 create or replace로 다시 실행한다.
--   drop function public.fill_store_facts(), public.menu_line(text[]); drop table public.store_facts;
