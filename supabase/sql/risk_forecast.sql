-- 문제 예측: 한도까지 얼마나 남았는지, 어떤 요청이 느려지는지, DB가 언제 다시 켜졌는지
-- menu_tips.sql 다음, 앱을 배포하기 전에 한 번 실행한다. 새 표와 예약 작업은 없다. 문제 예측의 숫자는 관리자가 화면을 열 때만 읽는다.
-- 함께 고치는 것: 5분 점검 사이에 DB가 잠깐 끊겼다가 다시 켜지면 지금은 문제 기록에 남지 않는다. 점검을 저장할 때 켜진 때를 보고 남긴다.
-- 여기서는 숫자만 세고, 며칠 뒤에 차는지와 얼마나 급한지는 앱의 domains/admin/lib/risks.js가 정한다.
begin;

create function public.admin_risks()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_slow jsonb;
begin
  perform public.assert_admin();

  -- 손님이 쓰는 요청이 걸린 시간. DB가 마지막으로 켜진 뒤의 기록이고, 부른 함수나 표의 이름만 꺼낸다 (검색어나 회원 정보는 들어 있지 않다).
  -- 이 기록을 읽지 못하는 환경에서도 나머지 숫자는 보여 준다
  begin
    select coalesce(jsonb_agg(to_jsonb(t) order by t.worst_ms desc), '[]') into v_slow
      from (
        select q.name, q.role, sum(q.calls)::bigint as calls, round((sum(q.total) / sum(q.calls))::numeric) as usual_ms, round(max(q.worst)::numeric) as worst_ms
          from (select r.rolname as role, s.calls, s.total_exec_time as total, s.max_exec_time as worst, substring(s.query from '"public"\."(\w+)"') as name
                  from extensions.pg_stat_statements s join pg_catalog.pg_roles r on r.oid = s.userid
                 where r.rolname in ('anon', 'authenticated') and s.dbid = (select oid from pg_catalog.pg_database where datname = current_database())) q
         where q.name is not null and q.name !~ '^(admin_|monitor_report$|usage_report$)'
         group by q.name, q.role
        having sum(q.calls) >= 5
         order by worst_ms desc limit 8) t;
  exception when others then
    v_slow := null;
  end;

  return jsonb_build_object(
    -- 하루의 가장 큰 값. 오늘 값은 지금까지다
    'days', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.day), '[]')
        from (select (at at time zone 'Asia/Seoul')::date as day, max(db_bytes) as db, max(file_bytes) as files, max(chat_used) as chat, max(chat_limit) as chat_limit
                from public.monitor_samples where at >= (v_today - 13)::timestamp at time zone 'Asia/Seoul' group by 1) t),
    'tables', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.bytes desc), '[]')
        from (select c.relname as name, pg_catalog.pg_total_relation_size(c.oid) as bytes
                from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
               order by 2 desc limit 3) t),
    'started_at', pg_catalog.pg_postmaster_start_time(),
    'connections', (select count(*) from pg_catalog.pg_stat_activity where backend_type = 'client backend'),
    'max_connections', current_setting('max_connections')::integer,
    'slow', v_slow,
    -- 방문 기록은 24시간에 3,000건까지만 받는다 (usage_stats.sql)
    'day_visits', (select count(*) from public.usage_visits where started_at > now() - interval '24 hours'),
    -- 어제까지 7일의 방문. 기록한 날이 7일보다 적으면 그 날수로 나눈다
    'visits', (select count(*) from public.usage_visits
                where started_at >= (v_today - 7)::timestamp at time zone 'Asia/Seoul' and started_at < v_today::timestamp at time zone 'Asia/Seoul'),
    'visit_days', (select least(7, greatest(0, v_today - (min(started_at) at time zone 'Asia/Seoul')::date)) from public.usage_visits)
  );
end;
$$;
revoke all on function public.admin_risks() from public, anon, authenticated, service_role;
grant execute on function public.admin_risks() to authenticated;

-- 점검을 시작하기 전부터 켜져 있었거나 이미 남긴 것은 지나간다. 다시 켜진 뒤 첫 점검에서 한 줄 남는다.
-- 얼마 동안 끊겼는지는 알 수 없어 시작과 끝에 켜진 때를 함께 적는다. 알림은 보내지 않는다
create function public.note_db_restart()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_at timestamptz := pg_catalog.pg_postmaster_start_time();
begin
  insert into public.monitor_incidents (kind, started_at, ended_at)
  select 'restart', v_at, v_at
   where exists (select 1 from public.monitor_checks where at < v_at)
     and not exists (select 1 from public.monitor_incidents where kind = 'restart' and started_at = v_at);
  return null;
exception when others then
  return null; -- 이 기록 때문에 점검 결과가 저장되지 않으면 안 된다
end;
$$;
revoke all on function public.note_db_restart() from public, anon, authenticated, service_role;
create trigger tr_note_db_restart after insert on public.monitor_checks
  for each statement execute function public.note_db_restart();

select public.accept_security();

commit;

notify pgrst, 'reload schema';

-- 되돌리기: 앱을 먼저 되돌린 뒤 실행한다.
--   drop trigger tr_note_db_restart on public.monitor_checks;
--   drop function public.note_db_restart(), public.admin_risks();
