-- 사장님에게 알려 줄 지원사업·혜택 (행정안전부 보조금24). owner_calendar.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
-- 누구의 정보도 아닌 공개 자료다. 표에는 앱이 직접 닿지 못하고 아래 함수로만 읽고 쓴다.
begin;

create table public.support_programs (
  id text primary key,          -- 보조금24 서비스ID
  name text not null,
  org text not null,            -- 소관기관
  sido text,                    -- 시·도 정식 이름. 비어 있으면 전국
  sigungu text,                 -- 시·군·구. 비어 있으면 그 시·도 전체
  field text not null,
  summary text not null,
  target text not null,
  due_text text not null,       -- 신청기한 원문
  due_end date,                 -- 원문에서 끝나는 날을 확실히 알 때만
  url text not null check (url like 'https://%'),
  checked date not null default (now() at time zone 'Asia/Seoul')::date
);
alter table public.support_programs enable row level security;
revoke all on public.support_programs from public, anon, authenticated;

-- 서버 함수(support-programs)가 전체 목록을 한 번에 넣는다. 목록에서 빠진 것은 지운다
create function public.save_support_programs(p_rows jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  -- 자료가 덜 온 날에 있던 것을 지우지 않는다
  if jsonb_array_length(p_rows) < greatest(50, (select count(*) / 2 from public.support_programs)) then
    raise exception '받은 지원사업이 너무 적습니다.';
  end if;
  delete from public.support_programs where id not in (select r ->> 'id' from jsonb_array_elements(p_rows) r);
  insert into public.support_programs (id, name, org, sido, sigungu, field, summary, target, due_text, due_end, url)
  select r.id, r.name, r.org, r.sido, r.sigungu, r.field, r.summary, r.target, r.due_text, r.due_end, r.url
    from jsonb_to_recordset(p_rows) r (id text, name text, org text, sido text, sigungu text, field text,
                                       summary text, target text, due_text text, due_end date, url text)
  on conflict (id) do update set name = excluded.name, org = excluded.org, sido = excluded.sido, sigungu = excluded.sigungu,
    field = excluded.field, summary = excluded.summary, target = excluded.target, due_text = excluded.due_text,
    due_end = excluded.due_end, url = excluded.url, checked = excluded.checked;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- 전국 것과 그 시·도 것을 돌려준다. 끝난 것은 빼고, 2주 넘게 새로 받지 못한 자료는 보여 주지 않는다
create function public.open_support_programs(p_sido text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.due_end nulls last, s.name), '[]') from public.support_programs s
   where (s.sido is null or s.sido = p_sido)
     and (s.due_end is null or s.due_end >= (now() at time zone 'Asia/Seoul')::date)
     and s.checked > (now() at time zone 'Asia/Seoul')::date - 14;
$$;

revoke all on function public.save_support_programs(jsonb), public.open_support_programs(text) from public, anon, authenticated;
grant execute on function public.open_support_programs(text) to authenticated;
grant select, insert, update, delete on public.support_programs to service_role;
grant execute on function public.save_support_programs(jsonb) to service_role;

select public.accept_security();
commit;

-- 받기 예약. support-programs 함수를 배포한 다음에 실행한다 (매일 아침 6시 10분, 한국 시간)
-- select cron.schedule('support-programs', '10 21 * * *', $$
--   select net.http_post(
--     url := 'https://zggkajpndvzhqfyvhuwo.supabase.co/functions/v1/support-programs',
--     headers := jsonb_build_object('Content-Type', 'application/json',
--       'x-monitor-key', (select decrypted_secret from vault.decrypted_secrets where name = 'monitor_key')),
--     body := '{}'::jsonb,
--     timeout_milliseconds := 120000
--   );
-- $$);

-- 되돌리기:
--   select cron.unschedule('support-programs');
--   drop function public.save_support_programs(jsonb), public.open_support_programs(text);
--   drop table public.support_programs;
--   select public.accept_security();
