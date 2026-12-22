-- AI 채팅: 이용 동의와 하루 사용량. ai-chat 함수를 배포하기 전에 한 번 실행한다.

-- 1. 이용 동의. 행이 있으면 동의한 것이고, 동의를 취소하면 지운다
create table public.ai_chat_consents (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  agreed_at timestamptz not null default now()
);
alter table public.ai_chat_consents enable row level security;
revoke all on public.ai_chat_consents from public, anon, authenticated;
grant select, delete on public.ai_chat_consents to authenticated;
grant insert (user_id) on public.ai_chat_consents to authenticated; -- 동의 시각은 서버가 적는다

create policy ai_chat_consents_select on public.ai_chat_consents
  for select to authenticated using ((select auth.uid()) = user_id);
create policy ai_chat_consents_insert on public.ai_chat_consents
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy ai_chat_consents_delete on public.ai_chat_consents
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 2. 하루 사용량. 질문 내용은 저장하지 않고 횟수만 센다. 서버 함수만 읽고 쓴다
create table public.ai_chat_usage (
  day date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  used integer not null default 0,
  primary key (user_id, day)
);
create table public.ai_chat_usage_total (
  day date primary key,
  used integer not null default 0
);
alter table public.ai_chat_usage enable row level security;
alter table public.ai_chat_usage_total enable row level security;
revoke all on public.ai_chat_usage, public.ai_chat_usage_total from public, anon, authenticated;
grant select, insert, update, delete on public.ai_chat_usage, public.ai_chat_usage_total to service_role;

-- 한 번 쓸 때마다 부른다. 'ok' 쓸 수 있음, 'user' 내 한도 끝, 'total' 전체 한도 끝
-- 날짜는 UTC로 센다. Cloudflare 무료 분량도 UTC 0시(한국 오전 9시)에 다시 채워진다
create function public.use_ai_chat_quota(p_user_id uuid, p_user_limit integer, p_total_limit integer)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
begin
  if exists (select 1 from public.ai_chat_usage_total where day = v_day and used >= p_total_limit) then
    return 'total';
  end if;

  insert into public.ai_chat_usage as u (user_id, day, used) values (p_user_id, v_day, 1)
  on conflict (user_id, day) do update set used = u.used + 1 where u.used < p_user_limit;
  if not found then
    return 'user';
  end if;

  insert into public.ai_chat_usage_total as t (day, used) values (v_day, 1)
  on conflict (day) do update set used = t.used + 1 where t.used < p_total_limit;
  if not found then
    return 'total';
  end if;

  delete from public.ai_chat_usage where user_id = p_user_id and day < v_day;
  return 'ok';
end;
$$;
revoke all on function public.use_ai_chat_quota(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.use_ai_chat_quota(uuid, integer, integer) to service_role;
