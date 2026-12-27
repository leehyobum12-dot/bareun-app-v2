-- 지역별 식당 수(store_regions)를 미리 세어 두고 바로 준다. store_facts.sql 다음에 한 번 실행한다. 화면은 바꾸지 않는다.
--
-- 손님이 앱을 열 때마다 공개 식당 전체(2026-12 기준 68,447곳)를 세어 평균 0.3초, 길면 2.6초가 걸렸고, 비회원의 제한 시간(3초)을 넘기도 했다.
-- 이제 10분마다 한 번만 센다. 앱도 이 목록을 한 시간 동안 다시 받지 않으므로 10분 늦는 것은 문제가 되지 않는다.
begin;

create table public.region_cache (
  one boolean primary key default true check (one), -- 줄은 하나뿐이다
  regions jsonb not null
);
alter table public.region_cache enable row level security;
revoke all on public.region_cache from public, anon, authenticated, service_role;

-- 1. 지금 세기. 내용은 store_regions.sql의 store_regions와 같다
create function public.count_regions()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'province', t.province, 'sigungu', t.sigungu, 'count', t.n,
      'south', t.south, 'north', t.north, 'west', t.west, 'east', t.east
    ) order by t.province, t.sigungu), '[]')
    from (
      select province, sigungu, count(*) as n,
             min(lat) as south, max(lat) as north, min(lng) as west, max(lng) as east
        from public.restaurants
       where is_verified and not is_closed and province is not null and sigungu is not null
       group by province, sigungu
    ) t
$$;

-- 2. 세어 둔 것을 준다. 아직 센 것이 없는 새 DB에서만 바로 센다
create or replace function public.store_regions()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce((select regions from public.region_cache where regions <> '[]'), public.count_regions())
$$;

-- 3. 10분마다 다시 센다. 달라진 것이 없으면 쓰지 않는다
create function public.refresh_regions()
returns void
language sql
security definer
set search_path to ''
as $$
  insert into public.region_cache as c (regions) select public.count_regions()
  on conflict (one) do update set regions = excluded.regions where c.regions <> excluded.regions
$$;
revoke all on function public.count_regions(), public.refresh_regions() from public, anon, authenticated, service_role;

select public.refresh_regions();
select cron.schedule('region-counts', '*/10 * * * *', 'select public.refresh_regions()');

-- 4. 모니터링 화면의 자동 작업 목록에 이름을 더한다
do $$
declare
  c_old constant text := $q$('monitor', '5분마다 서비스 점검'), $q$;
  v_def text := pg_get_functiondef('public.watch_items()'::regprocedure);
begin
  if strpos(v_def, c_old) = 0 then
    raise exception 'watch_items가 예상과 다릅니다. data_watch.sql과 비교해 주세요.';
  end if;
  execute replace(v_def, c_old, c_old || $q$('region-counts', '지역별 식당 수 세기'), $q$);
end;
$$;

select public.accept_security();

commit;

-- 되돌리기: store_regions.sql의 store_regions를 create or replace로 다시 실행하고, watch_items에서 region-counts를 뺀 뒤
--   select cron.unschedule('region-counts');
--   drop function public.refresh_regions(), public.count_regions();
--   drop table public.region_cache;
