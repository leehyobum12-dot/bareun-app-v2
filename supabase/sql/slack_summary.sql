-- 아침 요약: 매일 오전 9시 1분에 처리할 일과 어제 숫자를 슬랙으로 보낸다
-- local_picks.sql 다음, monitor 함수를 배포한 뒤에 한 번 실행한다. 예전 함수는 이 예약을 5분 점검으로 알아들어 요약이 오지 않는다.
begin;

-- 1. 할 일 숫자를 한 곳에서 센다. 관리자 화면(admin_todo)과 아침 요약이 함께 쓴다. 밖에서는 부를 수 없다
create function public.todo_items()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'reviews', (select jsonb_build_object('n', count(*), 'since', min(updated_at)) from public.owner_verifications where status = 'pending' and biz_reg_url is not null),
    'reports', (select jsonb_build_object('n', count(*), 'since', min(created_at)) from public.feedback where status = 'open' and kind = 'report'),
    'rights', (select jsonb_build_object('n', count(*), 'since', min(created_at)) from public.feedback where status = 'open' and kind = 'rights'),
    'inquiries', (select jsonb_build_object('n', count(*), 'since', min(created_at)) from public.feedback where status = 'open' and kind = 'inquiry'),
    'incidents', (select jsonb_build_object('n', count(*), 'since', min(started_at)) from public.monitor_incidents where ended_at is null),
    'local', (select jsonb_build_object('n', count(*), 'since', min(ready_at)) from public.local_ready()),
    'off', (select coalesce(jsonb_agg(name), '[]') from public.app_switches where not enabled),
    'no_phone', (select count(*) from public.restaurants where is_verified and not is_closed and coalesce(phone, '') = ''),
    'no_hours', (select count(*) from public.restaurants where is_verified and not is_closed and open_time is null),
    'chores', (select coalesce(jsonb_object_agg(title, at), '{}') from (select title, max(at) as at from public.admin_log where action = 'chore' group by title) c)
  );
$$;

create or replace function public.admin_todo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return public.todo_items();
end;
$$;

-- 2. 아침 요약에 넣을 값. 바깥 서비스로 나가므로 횟수만 담고 이름, 이메일, 문의 내용은 담지 않는다
create function public.daily_summary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'todo', public.todo_items(),
    'new_members', (select count(*) from public.profiles where created_at >= d.from_at and created_at < d.to_at),
    -- 이용 기록을 시작하기 전에는 0명이 아니라 비워 둔다
    'visitors', (select case when exists (select 1 from public.usage_visits where started_at < d.to_at)
                          then count(distinct visitor_id) end
                   from public.usage_visits where started_at >= d.from_at and started_at < d.to_at),
    -- AI 채팅 횟수는 오전 9시(UTC 0시)에 0으로 돌아간다. 방금 끝난 하루를 본다
    'chat', (select jsonb_build_object('used', t.used, 'failed', t.failed)
               from public.ai_chat_usage_total t where t.day = (now() at time zone 'utc')::date - 1),
    'incidents', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'started_at', started_at, 'ended_at', ended_at) order by started_at), '[]')
                    from public.monitor_incidents where ended_at is null or ended_at > now() - interval '24 hours')
  )
  from (select (t.today - 1)::timestamp at time zone 'Asia/Seoul' as from_at, t.today::timestamp at time zone 'Asia/Seoul' as to_at
          from (select (now() at time zone 'Asia/Seoul')::date as today) t) d;
$$;

revoke all on function public.todo_items(), public.daily_summary() from public, anon, authenticated, service_role;
grant execute on function public.daily_summary() to service_role;

-- 3. 매일 오전 9시 1분(한국 시간)
select cron.schedule('daily-summary', '1 0 * * *', $$
  select net.http_post(
    url := 'https://zggkajpndvzhqfyvhuwo.supabase.co/functions/v1/monitor',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-monitor-key', (select decrypted_secret from vault.decrypted_secrets where name = 'monitor_key')),
    body := '{"daily": true}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);

commit;

-- 되돌리기:
--   select cron.unschedule('daily-summary');
--   local_picks.sql 8번의 admin_todo를 다시 실행한다.
--   drop function public.daily_summary(), public.todo_items();
