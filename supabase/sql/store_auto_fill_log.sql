-- 수집 저장소가 저절로 채운 식당 정보(지금은 전화번호)를 작업 기록에 따로 남긴다.
-- 수집 저장소의 fill_phones.py를 처음 실행하기 전에 한 번 실행한다. 앱 배포와 순서는 상관없다.
--
-- 저절로 채운 줄은 action이 store_auto_fill이다. 한 번에 수만 줄이 생기므로
--   - 작업 기록 화면은 기본으로 관리자가 한 일만 보여 주고, 원하면 함께 본다
--   - 식당별 기록에는 늘 나오고, 하나씩 되돌릴 수 있다
--   - store_edit와 이름이 달라, 손님이 '전화번호가 달라요'로 신고하면 지금처럼 번호를 바로 가린다
--     (phone_reports.sql은 관리자가 store_edit로 확인한 번호만 가리지 않는다)
begin;

-- 1. 작업 기록. p_auto가 참이면 저절로 채운 것도 함께. 식당별로 볼 때는 늘 함께
drop function public.admin_logs(bigint, bigint);
create function public.admin_logs(p_store bigint default null, p_before bigint default null, p_auto boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform public.assert_admin();
  return (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]') from (
      select l.id, l.at, l.action, l.target_id, l.title, l.before, l.after, l.note, l.undone_at, p.nickname as admin
        from public.admin_log l left join public.profiles p on p.id = l.admin_id
       where (p_store is null or l.target_id = p_store and (l.action like 'store%' or l.action like 'review%'))
         and (p_store is not null or p_auto or l.action <> 'store_auto_fill')
         and (p_before is null or l.id < p_before)
       order by l.id desc limit 20) t
  );
end;
$$;
revoke all on function public.admin_logs(bigint, bigint, boolean) from public, anon, authenticated;
grant execute on function public.admin_logs(bigint, bigint, boolean) to authenticated;

-- 2. 되돌리기. 저절로 채운 것도 관리자가 하나씩 되돌린다
create or replace function public.admin_undo(p_log_id bigint)
returns bigint
language plpgsql
security definer
set search_path to ''
as $$
declare
  l public.admin_log;
begin
  perform public.assert_admin();
  select * into l from public.admin_log where id = p_log_id for update;
  if l.id is null or l.undone_at is not null or l.action not in ('store_edit', 'store_hide', 'store_show', 'store_auto_fill') then
    raise exception '되돌릴 수 없는 작업입니다.';
  end if;
  update public.admin_log set undone_at = now() where id = p_log_id;
  return public.change_store(l.target_id, l.after, l.before, 'store_undo', null);
end;
$$;

-- 보안 자동 점검에 일부러 바꾼 것을 알린다
select public.accept_security();

commit;

-- 되돌리기: admin_tools.sql의 admin_logs(bigint, bigint)와 admin_undo를 다시 만들고 권한을 다시 준다.
--   drop function public.admin_logs(bigint, bigint, boolean);
--   select public.accept_security();
