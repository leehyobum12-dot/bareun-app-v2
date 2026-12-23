-- 모니터링: 앱 오류와 속도, 5분마다 하는 상태 점검, 문제가 생기면 관리자에게 알림
-- admin_stats.sql 다음에 한 번 실행하고, 이어서 monitor 함수를 배포한다. 함수가 없으면 점검이 기록되지 않는다.
begin;

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1. 앱에서 난 오류. 누구에게 났는지는 남기지 않고 한 시간 단위로 횟수만 센다
create table public.app_problems (
  hour timestamptz not null,
  key text not null,          -- 아래 다섯 칸을 줄인 값
  kind text not null,         -- error 스크립트 오류, crash 화면이 멈춤, server 서버가 5xx로 답함
  screen text not null,
  message text not null,
  place text not null,        -- 오류가 난 파일과 줄
  release text not null,      -- 배포 버전
  uses integer not null default 0,
  last_at timestamptz not null default now(),
  primary key (hour, key)
);

-- 2. 첫 화면이 보이기까지 걸린 시간. 1: 1초 안, 2: 1.8초 안, 3: 3초 안, 4: 그보다 느림
create table public.app_speed (
  day date not null,
  bucket smallint not null check (bucket between 1 and 4),
  uses integer not null default 0,
  primary key (day, bucket)
);

-- 3. 상태 점검 결과
create table public.monitor_checks (
  at timestamptz not null default now(),
  target text not null check (target in ('site', 'data', 'login', 'chat')),
  ok boolean not null,
  ms integer not null,
  primary key (target, at)
);

-- 4. 점검할 때의 사용량
create table public.monitor_samples (
  at timestamptz primary key default now(),
  chat_used integer not null,
  chat_failed integer not null,
  chat_limit integer,
  db_bytes bigint not null,
  file_bytes bigint not null
);

-- 5. 문제가 시작되고 끝난 때
create table public.monitor_incidents (
  id bigint generated always as identity primary key,
  kind text not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index monitor_incidents_open_idx on public.monitor_incidents (kind) where ended_at is null;

alter table public.app_problems enable row level security;
alter table public.app_speed enable row level security;
alter table public.monitor_checks enable row level security;
alter table public.monitor_samples enable row level security;
alter table public.monitor_incidents enable row level security;
revoke all on public.app_problems, public.app_speed, public.monitor_checks, public.monitor_samples, public.monitor_incidents
  from public, anon, authenticated;

-- 6. 앱이 오류와 속도를 보내는 곳. 비회원 열쇠로만 부르므로 누구의 기록인지 알 수 없다
create function public.record_health(p_release text, p_speed integer default null, p_problems jsonb default '[]')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_screens constant text[] := array['home', 'detail', 'login', 'signup', 'mypage', 'owner', 'admin', 'etc'];
  v_hour timestamptz := date_trunc('hour', now());
  v_release text := case when p_release ~ '^[a-z0-9]{1,12}$' then p_release else 'etc' end;
begin
  if p_speed between 0 and 120000 then
    insert into public.app_speed as t (day, bucket, uses)
    values ((now() at time zone 'Asia/Seoul')::date,
            case when p_speed <= 1000 then 1 when p_speed <= 1800 then 2 when p_speed <= 3000 then 3 else 4 end, 1)
    on conflict (day, bucket) do update set uses = t.uses + 1;
  end if;

  if jsonb_typeof(p_problems) is distinct from 'array' or jsonb_array_length(p_problems) not between 1 and 10 then
    return;
  end if;

  -- 가짜 오류를 쏟아부어도 저장 공간이 차지 않게 한 시간에 200가지까지만 새로 받는다
  insert into public.app_problems as t (hour, key, kind, screen, message, place, release, uses)
  select v_hour, md5(concat_ws('|', kind, screen, message, place, v_release)), kind, screen, message, place, v_release, 1
    from (
      select distinct p.kind,
             case when p.screen = any (c_screens) then p.screen else 'etc' end as screen,
             -- 앱에서 한 번 지우고 보내지만, 이메일과 긴 숫자는 여기서도 지운다
             left(regexp_replace(regexp_replace(p.message, '[^\s@]+@[^\s@]+', '[메일]', 'g'), '\d{5,}', '#', 'g'), 200) as message,
             left(coalesce(p.place, ''), 120) as place
        from jsonb_to_recordset(p_problems) as p (kind text, screen text, message text, place text)
       where p.kind in ('error', 'crash', 'server') and length(p.message) > 0
    ) s
   where (select count(*) from public.app_problems where hour = v_hour) < 200
      or exists (select 1 from public.app_problems x
                  where x.hour = v_hour and x.key = md5(concat_ws('|', s.kind, s.screen, s.message, s.place, v_release)))
   order by 2
  on conflict (hour, key) do update set uses = least(t.uses + 1, 1000000), last_at = now();
end;
$$;
revoke all on function public.record_health(text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.record_health(text, integer, jsonb) to anon;

-- 7. 점검을 부를 때 쓰는 열쇠. 사람이 옮겨 적지 않도록 여기서 만들어 Vault에만 둔다
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'monitor_key');

create function public.monitor_key_ok(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'monitor_key' and decrypted_secret = p_key);
$$;

-- 마지막 점검이 몇 초 전인지. 바깥 점검(GitHub Actions)이 DB와 점검이 모두 살아 있는지 볼 때 쓴다
create function public.monitor_age()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select extract(epoch from now() - max(at))::integer from public.monitor_checks;
$$;

-- 8. 점검 결과를 저장하고 문제를 판단한다. 새로 생기거나 끝난 문제만 돌려준다
create function public.monitor_save(p_checks jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_mb constant bigint := 1024 * 1024;
  v_hour timestamptz := date_trunc('hour', now());
  v_s public.monitor_samples;
  v_old public.monitor_samples;
  v_recent integer;
  v_crash integer;
  v_usual numeric;
  v_kind text;
  v_bad boolean;
  v_changes jsonb := '[]';
begin
  perform pg_advisory_xact_lock(hashtext('monitor_save'));

  insert into public.monitor_checks (target, ok, ms)
  select c.target, c.ok, least(greatest(c.ms, 0), 60000)
    from jsonb_to_recordset(p_checks) as c (target text, ok boolean, ms integer);

  insert into public.monitor_samples (chat_used, chat_failed, chat_limit, db_bytes, file_bytes)
  select coalesce(t.used, 0), coalesce(t.failed, 0), t.daily_limit, pg_database_size(current_database()),
         (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects)
    from (select 1) one left join public.ai_chat_usage_total t on t.day = (now() at time zone 'utc')::date
  returning * into v_s;

  -- 한 시간쯤 전 사용량. AI 채팅 횟수는 UTC 0시에 0으로 돌아가므로 같은 날 것만 견준다
  select * into v_old from public.monitor_samples
   where at <= now() - interval '55 minutes' and at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
   order by at desc limit 1;

  select coalesce(sum(uses), 0), coalesce(sum(uses) filter (where kind = 'crash'), 0) into v_recent, v_crash
    from public.app_problems where hour >= v_hour - interval '1 hour';
  select coalesce(sum(uses), 0) / 168.0 into v_usual
    from public.app_problems where hour >= v_hour - interval '169 hours' and hour < v_hour - interval '1 hour';

  for v_kind, v_bad in
    -- 한 번 실패는 잠깐의 끊김일 수 있어 두 번 이어져야 문제로, 세 번 이어 성공해야 끝난 것으로 본다
    select t.target, case when bool_and(not t.ok) filter (where t.n <= 2) then true when bool_and(t.ok) then false end
      from (select target, ok, row_number() over (partition by target order by at desc) as n
              from public.monitor_checks where at > now() - interval '1 hour') t
     where t.n <= 3 group by t.target having count(*) >= 2
    union all
    select 'chat_failed', v_s.chat_failed - coalesce(v_old.chat_failed, 0) >= 3
                      and (v_s.chat_failed - coalesce(v_old.chat_failed, 0)) * 2 >= v_s.chat_used - coalesce(v_old.chat_used, 0)
    union all
    select 'chat_limit', coalesce(v_s.chat_used >= v_s.chat_limit * 0.8, false)
    union all
    -- 최근 1~2시간의 오류가 평소의 3배를 넘거나, 화면이 멈춘 일이 5번 이상
    select 'errors', v_crash >= 5 or (v_recent >= 20 and v_recent >= v_usual * 2 * 3)
    union all
    -- Supabase 무료 요금제 한도(DB 500MB, 파일 1GB)의 80%
    select 'storage', v_s.db_bytes >= 400 * c_mb or v_s.file_bytes >= 800 * c_mb
  loop
    if v_bad then
      insert into public.monitor_incidents (kind) values (v_kind) on conflict (kind) where ended_at is null do nothing;
      if found then
        v_changes := v_changes || jsonb_build_object('kind', v_kind, 'state', 'started');
      end if;
    elsif not v_bad then
      -- 횟수로 보는 문제는 기준값 근처에서 오르내릴 수 있어 한 시간은 이어진 것으로 본다. 알림이 쏟아지지 않는다
      update public.monitor_incidents set ended_at = now()
       where kind = v_kind and ended_at is null
         and (kind in ('site', 'data', 'login', 'chat') or started_at <= now() - interval '1 hour');
      if found then
        v_changes := v_changes || jsonb_build_object('kind', v_kind, 'state', 'ended');
      end if;
    end if;
  end loop;

  delete from public.app_problems where hour < now() - interval '30 days';
  delete from public.app_speed where day < (now() - interval '6 months')::date;
  delete from public.monitor_checks where at < now() - interval '30 days';
  delete from public.monitor_samples where at < now() - interval '30 days';
  delete from public.monitor_incidents where ended_at < now() - interval '6 months';
  return v_changes;
end;
$$;

revoke all on function public.monitor_key_ok(text), public.monitor_age(), public.monitor_save(jsonb) from public, anon, authenticated;
grant execute on function public.monitor_key_ok(text), public.monitor_age(), public.monitor_save(jsonb) to service_role;

-- 9. 관리자 모니터링 화면
create function public.monitor_report()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_hour timestamptz := date_trunc('hour', now());
begin
  if not public.is_admin() then
    raise exception '관리자만 볼 수 있습니다.';
  end if;

  return jsonb_build_object(
    'checked_at', (select max(at) from public.monitor_checks),
    'targets', (
      select coalesce(jsonb_object_agg(target, jsonb_build_object('ok', ok, 'ms', ms, 'checks', checks, 'passed', passed, 'usual_ms', usual_ms)), '{}')
        from (select distinct on (target) target, ok, ms,
                     count(*) over w as checks, count(*) filter (where ok) over w as passed,
                     round(avg(ms) filter (where ok) over w) as usual_ms
                from public.monitor_checks where at > now() - interval '24 hours'
              window w as (partition by target)
               order by target, at desc) t),
    -- 24시간을 30분씩 나눈 칸. 점검이 없던 칸은 checks가 0이다
    'slots', (
      select jsonb_agg(jsonb_build_object('at', s.at, 'checks', coalesce(c.checks, 0), 'failed', c.failed) order by s.at)
        from (select date_bin('30 minutes', now(), 'epoch'::timestamptz) - i * interval '30 minutes' as at from generate_series(0, 47) i) s
        left join (select date_bin('30 minutes', at, 'epoch'::timestamptz) as slot, count(*) as checks,
                          coalesce(jsonb_agg(distinct target) filter (where not ok), '[]') as failed
                     from public.monitor_checks where at > now() - interval '25 hours' group by 1) c on c.slot = s.at),
    'incidents', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.ended_at is not null, t.started_at desc), '[]')
        from (select kind, started_at, ended_at from public.monitor_incidents
               where started_at > now() - interval '30 days' or ended_at is null
               order by ended_at is not null, started_at desc limit 20) t),
    'error_days', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'uses', coalesce(p.uses, 0)) order by d.day)
        from (select v_today - i as day from generate_series(0, 6) i) d
        left join (select (hour at time zone 'Asia/Seoul')::date as day, sum(uses) as uses from public.app_problems
                    where hour > now() - interval '8 days' group by 1) p using (day)),
    'problems', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.uses desc, t.last_at desc), '[]')
        from (select kind, message, sum(uses) as uses, max(last_at) as last_at, min(hour) as first_at,
                     (array_agg(place order by last_at desc))[1] as place,
                     (array_agg(release order by last_at desc))[1] as release,
                     jsonb_agg(distinct screen) as screens
                from public.app_problems where hour >= (v_today - 6)::timestamp at time zone 'Asia/Seoul'
               group by kind, message order by uses desc, last_at desc limit 15) t),
    'speed', (
      select coalesce(jsonb_object_agg(bucket, uses), '{}')
        from (select bucket, sum(uses) as uses from public.app_speed where day > v_today - 7 group by bucket) t),
    'sample', (select to_jsonb(s) from public.monitor_samples s order by at desc limit 1),
    'devices', (select count(*) from public.device_tokens d join public.profiles p on p.id = d.user_id
                 where p.user_type = 'admin' and d.platform = 'web')
  );
end;
$$;
revoke all on function public.monitor_report() from public, anon, authenticated;
grant execute on function public.monitor_report() to authenticated;

-- 10. 5분마다 점검한다
select cron.schedule('monitor', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://zggkajpndvzhqfyvhuwo.supabase.co/functions/v1/monitor',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-monitor-key', (select decrypted_secret from vault.decrypted_secrets where name = 'monitor_key')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);
-- 점검 실행 기록이 계속 쌓이지 않게 한다
select cron.schedule('monitor-cleanup', '17 19 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);

commit;

-- 되돌리기:
--   select cron.unschedule('monitor'), cron.unschedule('monitor-cleanup');
--   drop function public.record_health(text, integer, jsonb), public.monitor_key_ok(text), public.monitor_age(),
--     public.monitor_save(jsonb), public.monitor_report();
--   drop table public.app_problems, public.app_speed, public.monitor_checks, public.monitor_samples, public.monitor_incidents;
--   delete from vault.secrets where name = 'monitor_key';
