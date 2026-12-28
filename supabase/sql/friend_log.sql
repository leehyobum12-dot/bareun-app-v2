-- 친구와 채팅의 접속 기록: 초대하거나 보낸 때와 IP를 3개월 남긴다. friends.sql 다음에 한 번 실행한다.
--
-- 통신비밀보호법 시행령 제41조 제2항 제2호(인터넷 로그기록과 접속지 추적자료 3개월)를 지키려는 것이다.
-- 앱에서 읽는 함수는 일부러 만들지 않는다. 법원의 허가 등 법에서 정한 요청이 왔을 때만 SQL로 꺼낸다.
begin;

create table public.friend_log (
  id bigint generated always as identity primary key,
  user_id uuid not null,      -- 탈퇴해도 3개월은 남아야 해서 auth.users와 잇지 않는다
  ip text,
  created_at timestamptz not null default now()
);
create index friend_log_at_idx on public.friend_log (created_at);
alter table public.friend_log enable row level security;
revoke all on public.friend_log from public, anon, authenticated;

-- 초대, 받아들이기, 확인, 보내기가 모두 이 함수를 지난다. 기록을 남기므로 stable이 아니다
create or replace function public.assert_friend_write()
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_friends();
begin
  if exists (select 1 from public.friend_bans where user_id = v_uid and (until is null or until > now())) then
    raise exception '친구와 채팅 이용이 제한되어 있어요. 신고 · 문의에서 이의를 낼 수 있어요.';
  end if;
  if not exists (select 1 from public.friend_people where user_id = v_uid) then raise exception '별명을 먼저 정해 주세요.'; end if;
  insert into public.friend_log (user_id, ip) values (v_uid, public.request_ip());
  return v_uid;
end;
$$;

create or replace function public.clean_friends()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.friends where ended_at < now() - interval '30 days';
  delete from public.friend_messages where created_at < now() - interval '1 year';
  delete from public.friend_invites where coalesce(closed_at, joined_at, created_at) < now() - interval '30 days';
  delete from public.friend_reports where closed_at < now() - interval '3 years';
  delete from public.friend_bans where until < now();
  delete from public.friend_log where created_at < now() - interval '3 months';
$$;

select public.accept_security();
commit;

-- 되돌리기: friends.sql의 assert_friend_write와 clean_friends를 다시 만든 뒤
--   drop table public.friend_log; select public.accept_security();
