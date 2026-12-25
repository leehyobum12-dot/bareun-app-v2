-- 매일 살펴보기: 식당 자료, 자동 작업, 손님 움직임이 평소와 다른지 본다
-- slack_summary.sql 다음, monitor와 send-push 함수를 배포한 뒤, 앱을 배포하기 전에 한 번 실행한다.
begin;

-- 1. 앱에 보이는 식당 수를 하루에 한 번 적어 둔다. 갑자기 줄었는지 견줄 때 쓴다
create table public.store_counts (
  day date primary key,
  shown integer not null
);
alter table public.store_counts enable row level security;
revoke all on public.store_counts from public, anon, authenticated;

create function public.save_store_count()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.store_counts (day, shown)
  select (now() at time zone 'Asia/Seoul')::date, count(*) from public.restaurants where is_verified and not is_closed
  on conflict (day) do update set shown = excluded.shown;
$$;

-- 2. 살펴본 결과. 관리자 화면(admin_watch)과 아침 요약(daily_summary)이 함께 쓴다. 횟수와 날짜만 담는다
create function public.watch_items()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with today as (select (now() at time zone 'Asia/Seoul')::date as day),
  -- 자료마다 마지막으로 들어온 때와 기다려 줄 날수. 예약 작업은 요청만 보내고 '성공'으로 끝나므로 결과가 들어왔는지를 본다
  sources (rank, key, name, help, max_days, at) as (
    values
      -- 인증 명단과 후보는 PC가 일주일마다 새로 받는다. 명단이 여럿이면 가장 오래된 것을 본다.
      -- 후보는 한꺼번에 다시 만들어 모든 줄의 built_at이 같다. 8만 줄을 다 읽지 않게 한 줄만 본다
      (1, 'certs', '인증 식당 명단', '수집하는 PC가 켜져 있는지 보세요', 10, (select min(completed_at) from public.pipeline_checkpoints
         where scope = 'nationwide' and source in ('safe_restaurant', 'food_safety', 'low_sodium'))),
      (2, 'candidates', '앱에 넣을 식당 후보', '수집하는 PC가 켜져 있는지 보세요', 10, (select built_at from public.pipeline_candidates limit 1)),
      -- 인허가 자료는 사람이 파일로 받아 넣는다
      (3, 'permits', '음식점 인허가 자료', '새 파일을 받아 넣을 때예요', 60, (select max(completed_at) from public.pipeline_checkpoints
         where scope = 'nationwide' and source = 'general_restaurant')),
      -- 시장이 쉬는 일요일과 명절에는 새 시세가 없다
      (4, 'prices', '도매 시세', '시세를 주는 곳이 바뀌었는지 봐야 해요', 6, (select max(day)::timestamp at time zone 'Asia/Seoul' from public.market_prices))
  ),
  -- 매일 하거나 몇 분마다 하는 예약 작업. 최근 기록은 7일 치만 남는다 (monitor-cleanup)
  jobs as (
    select j.jobname as key, coalesce(n.name, j.jobname) as name, r.at,
           case when not j.active or r.at < now() - case when j.schedule like '*/%' then interval '1 hour' else interval '26 hours' end then 'stopped'
                when r.status = 'failed' then 'failed'
                when r.status is null then 'new'
                else 'ok' end as state
      from cron.job j
      left join (values
        ('monitor', '5분마다 서비스 점검'), ('daily-summary', '아침 요약 보내기'), ('store-count', '식당 수 적어 두기'),
        ('market-prices', '도매 시세 받기'), ('saved-store-changes', '저장한 식당 소식 알리기'),
        ('owner-dates', '사장님 일정 알리기'), ('release-idle-claims', '멈춘 가게 신청 풀기'),
        ('feedback-cleanup', '오래된 신고·문의 지우기'), ('group-pick-cleanup', '끝난 투표 지우기'),
        ('close-idle-sessions', '오래된 로그인 정리'), ('monitor-cleanup', '점검 기록 정리')
      ) as n (key, name) on n.key = j.jobname
      left join lateral (select d.status, d.start_time as at from cron.job_run_details d
                          where d.jobid = j.jobid and d.status in ('succeeded', 'failed')
                          order by d.runid desc limit 1) r on true
     where j.schedule ~ '^\S+ \S+ \* \* \*$'
  ),
  shown as (
    select (select count(*) from public.restaurants where is_verified and not is_closed) as n, b.day, b.shown as before
      from today t left join lateral (select c.day, c.shown from public.store_counts c where c.day < t.day order by c.day desc limit 1) b on true
  ),
  -- 어제를 그 앞 14일의 가운데 값과 견준다. 아무도 오지 않은 날도 0으로 센다
  days as (select t.day - i as day, i from today t, generate_series(1, 15) i),
  began as (select (min(started_at) at time zone 'Asia/Seoul')::date as day from public.usage_visits),
  visits as (
    select (v.started_at at time zone 'Asia/Seoul')::date as day, count(distinct v.visitor_id) as n
      from public.usage_visits v, today t
     where v.started_at >= (t.day - 15)::timestamp at time zone 'Asia/Seoul' and v.started_at < t.day::timestamp at time zone 'Asia/Seoul'
     group by 1
  ),
  views as (select v.day, sum(v.views) as n from public.usage_store_views v, today t where v.day between t.day - 15 and t.day - 1 group by 1),
  behaviour as (
    select k.rank, k.key, k.name, k.unit, least(14, greatest(0, t.day - 1 - (select day from began))) as days,
           (select coalesce(sum(c.n), 0) from (select day, n, 'visitors' as key from visits union all select day, n, 'views' from views) c
             where c.key = k.key and c.day = t.day - 1) as yesterday,
           (select percentile_cont(0.5) within group (order by coalesce(c.n, 0))
              from days d left join (select day, n, 'visitors' as key from visits union all select day, n, 'views' from views) c
                on c.day = d.day and c.key = k.key where d.i > 1) as usual
      from today t, (values (1, 'visitors', '이용자', '명'), (2, 'views', '식당 자세히 보기', '회')) as k (rank, key, name, unit)
  )
  select jsonb_build_object(
    'sources', (select jsonb_agg(jsonb_build_object('key', key, 'name', name, 'help', help, 'at', at, 'max_days', max_days,
                                                    'late', coalesce(at < now() - make_interval(days => max_days), false)) order by rank) from sources),
    -- 100곳 넘게, 그리고 1% 넘게 줄면 알린다. 겹친 가게를 합치거나 폐업을 숨기면 조금씩은 늘 줄어든다
    'stores', (select jsonb_build_object('shown', n, 'before', before, 'before_day', day,
                                         'dropped', coalesce(before - n > greatest(100, before * 0.01), false)) from shown),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'name', name, 'at', at, 'state', state)
                                       order by state not in ('stopped', 'failed'), name), '[]') from jobs),
    -- 하루 20이 안 되면 몇 명 차이로도 절반이 되므로 견주지 않는다
    'behaviour', (select jsonb_agg(jsonb_build_object('key', key, 'name', name, 'unit', unit, 'days', coalesce(days, 0), 'yesterday', yesterday,
                                                      'usual', case when days = 14 then round(usual) end,
                                                      'state', case when days is null or days < 14 then 'collecting' when usual < 20 then 'small'
                                                                    when yesterday < usual * 0.5 then 'low' else 'ok' end) order by rank) from behaviour)
  );
$$;

create function public.admin_watch()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return public.watch_items();
end;
$$;

revoke all on function public.save_store_count(), public.watch_items(), public.admin_watch() from public, anon, authenticated, service_role;
grant execute on function public.admin_watch() to authenticated;

-- 3. 아침 요약에 더한다. 나머지는 slack_summary.sql과 같다
do $$
declare
  c_old constant text := $q$'todo', public.todo_items(),$q$;
  v_def text := pg_get_functiondef('public.daily_summary()'::regprocedure);
begin
  if strpos(v_def, c_old) = 0 then
    raise exception 'daily_summary가 예상과 다릅니다. slack_summary.sql과 비교해 주세요.';
  end if;
  execute replace(v_def, c_old, c_old || $q$
    'watch', public.watch_items(),$q$);
end;
$$;

-- 4. 매일 오전 8시 50분(한국 시간). 9시 1분 요약은 어제 이맘때 숫자와 견준다
select public.save_store_count();
select cron.schedule('store-count', '50 23 * * *', 'select public.save_store_count()');

commit;

-- 되돌리기:
--   select cron.unschedule('store-count');
--   slack_summary.sql 2번의 daily_summary를 create or replace로 다시 실행한다.
--   drop function public.admin_watch(), public.watch_items(), public.save_store_count(); drop table public.store_counts;
