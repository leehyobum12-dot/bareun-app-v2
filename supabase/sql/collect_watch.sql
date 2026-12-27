-- 수집 PC의 실행 결과를 적어 두고, 이상할 때만 아침 요약과 모니터링 화면에 알린다
-- data_watch.sql 다음에, monitor와 send-push 함수를 배포한 뒤 한 번 실행한다.
begin;

-- 1. 수집 PC가 한 번 돌 때마다 한 줄. failed는 실패한 일의 이름 (python 저장소의 auto_collect.py가 적는다)
create table public.pipeline_runs (
  finished_at timestamptz primary key default now(),
  failed text[] not null default '{}'
);
alter table public.pipeline_runs enable row level security;
revoke all on public.pipeline_runs from public, anon, authenticated, service_role;
grant select, insert on public.pipeline_runs to service_role;

-- 2. 자동 작업 목록에 더할 것: 마지막 수집 결과, 지난번보다 10% 넘게 줄어든 자료
create function public.watch_collect()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with names (source, name) as (values
    ('safe_restaurant', '안심식당'), ('food_safety', '식품안심업소'), ('low_sodium', '나트륨 줄이기'),
    ('model_restaurant', '모범음식점'), ('good_price', '착한가격업소'), ('shop_place', '상가정보'),
    ('general_restaurant', '일반음식점 인허가'), ('rest_cafe', '휴게음식점 인허가'), ('bakery', '제과점 인허가'),
    ('tourist_info', '관광정보'), ('build', '후보 고르기'), ('crash', '중간에 멈춤')),
  last as (select finished_at as at, failed from public.pipeline_runs order by finished_at desc limit 1),
  -- PC는 매일 돈다. 하루 꺼 둔 것은 알리지 않고 이틀을 넘으면 알린다
  run as (
    select l.at, case when l.at < now() - interval '50 hours' then 'stopped' when cardinality(l.failed) > 0 then 'failed' else 'ok' end as state,
           (select string_agg(coalesce(n.name, f), ', ') from unnest(l.failed) f left join names n on n.source = f) as failed
      from last l
  ),
  batches as (
    select b.source, b.row_count as rows, b.created_at as at,
           lead(b.row_count) over w as before, row_number() over w as nth
      from public.pipeline_raw_batches b
     where b.scope = 'nationwide' and b.complete
    window w as (partition by b.source order by b.batch_id desc)
  ),
  items as (
    select 1 as rank, 'pc-collect' as key, 'PC 식당 수집' as name, at, state,
           case state when 'stopped' then floor(extract(epoch from now() - at) / 86400) || '일째 돌지 않았어요. 수집하는 PC를 켜 주세요'
                      when 'failed' then '실패: ' || failed end as note
      from run
    union all
    select 2, 'drop-' || b.source, n.name || ' 자료가 크게 줄었어요', b.at, 'failed',
           to_char(b.before, 'FM999,999,999') || '건 → ' || to_char(b.rows, 'FM999,999,999') || '건. 후보를 앱에 넣기 전에 확인하세요'
      from batches b join names n on n.source = b.source
     where b.nth = 1 and b.source <> 'tourist_info' and b.rows < b.before * 0.9
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('key', key, 'name', name, 'at', at, 'state', state, 'note', note)) order by rank, key), '[]')
    from items;
$$;

revoke all on function public.watch_collect() from public, anon, authenticated, service_role;

-- 3. 자동 작업 목록 앞에 붙인다. 나머지는 data_watch.sql과 같다
do $$
declare
  c_old constant text := $q$'jobs', (select coalesce(jsonb_agg($q$;
  v_def text := pg_get_functiondef('public.watch_items()'::regprocedure);
begin
  if strpos(v_def, c_old) = 0 then
    raise exception 'watch_items가 예상과 다릅니다. data_watch.sql과 비교해 주세요.';
  end if;
  execute replace(v_def, c_old, $q$'jobs', public.watch_collect() || (select coalesce(jsonb_agg($q$);
end;
$$;

select public.accept_security();
commit;

-- 되돌리기:
--   data_watch.sql의 watch_items를 create or replace로 다시 실행한다.
--   drop function public.watch_collect(); drop table public.pipeline_runs;
