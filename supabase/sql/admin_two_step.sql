-- 관리자 2단계 인증과 오래된 로그인 정리. abuse_limits.sql 다음에 한 번 실행하고, 이어서 앱과 send-push 함수를 배포한다.
--
-- 실행하면 관리자 기능은 인증 앱의 번호를 넣은 로그인에서만 된다. 인증 앱 등록은 번호 없이도 할 수 있어 관리자가 잠기지 않는다.
-- 인증 앱을 모두 잃어버리면 Supabase 대시보드의 SQL Editor에서 아래를 실행하고 다시 등록한다.
--   delete from auth.mfa_factors where user_id in (select id from public.profiles where user_type = 'admin');
begin;

-- 1. 관리자가 마지막으로 화면을 만진 때. 로그인(기기)마다 한 줄이다
create table public.admin_activity (
  session_id uuid primary key,
  seen_at timestamptz not null default now()
);
alter table public.admin_activity enable row level security;
revoke all on public.admin_activity from public, anon, authenticated;

-- 2. 관리자 기능과 서류 보기는 모두 이 함수로 확인한다. 조건을 바꾸면 전부 함께 바뀐다
create or replace function public.is_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  v_code_at timestamptz; -- 인증 번호를 마지막으로 넣은 때
begin
  -- 식당 목록처럼 줄마다 부르는 곳이 있어 회원은 여기서 바로 끝낸다
  if c ->> 'aal' is distinct from 'aal2'
     or not exists (select 1 from public.profiles where id = (c ->> 'sub')::uuid and user_type = 'admin') then
    return false;
  end if;

  select to_timestamp(max((a ->> 'timestamp')::bigint)) into v_code_at
    from jsonb_array_elements(c -> 'amr') a where a ->> 'method' = 'totp';

  return coalesce(v_code_at > now() - interval '8 hours', false)
    -- 앱은 30분을 쉬면 화면을 잠근다. 5분마다 알리므로 그만큼 더 기다린다
    and (v_code_at > now() - interval '35 minutes'
         or exists (select 1 from public.admin_activity
                     where session_id = (c ->> 'session_id')::uuid and seen_at > now() - interval '35 minutes'))
    -- 다른 기기에서 로그아웃시킨 로그인은 바로 막는다
    and exists (select 1 from auth.sessions where id = (c ->> 'session_id')::uuid);
end;
$$;

-- 3. 관리자가 화면을 쓰는 동안 앱이 부른다. false면 번호를 다시 넣어야 한다
create function public.admin_ping()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then return false; end if;
  insert into public.admin_activity as t (session_id) values ((auth.jwt() ->> 'session_id')::uuid)
  on conflict (session_id) do update set seen_at = now();
  delete from public.admin_activity where seen_at < now() - interval '1 day';
  return true;
end;
$$;
revoke all on function public.admin_ping() from public, anon, authenticated;
grant execute on function public.admin_ping() to authenticated;

-- 4. 쓰지 않는 로그인을 끊는다. Supabase의 자동 만료 설정은 유료라 매일 직접 지운다
-- 앱을 열면 로그인이 이어지며 refreshed_at이 바뀌므로, 계속 쓰는 사람은 로그아웃되지 않는다
create function public.close_idle_sessions()
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from auth.sessions s using public.profiles p
     where p.id = s.user_id
       and greatest(s.created_at, s.refreshed_at at time zone 'utc') < now() - case p.user_type
             when 'admin' then interval '1 day' when 'owner' then interval '30 days' else interval '90 days' end
    returning 1
  )
  select count(*)::integer from gone;
$$;
revoke all on function public.close_idle_sessions() from public, anon, authenticated;
select cron.schedule('close-idle-sessions', '40 19 * * *', 'select public.close_idle_sessions()'); -- 오전 4시 40분

commit;

notify pgrst, 'reload schema';

-- 되돌리기:
--   select cron.unschedule('close-idle-sessions');
--   create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
--     $f$ select exists (select 1 from public.profiles where id = public.get_jwt_uid() and user_type = 'admin') $f$;
--   drop function public.admin_ping(), public.close_idle_sessions(); drop table public.admin_activity;
