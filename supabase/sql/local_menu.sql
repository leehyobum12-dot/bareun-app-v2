-- 동네 손맛: 소개 중인 식당의 대표 메뉴를 관리자가 적고 고친다.
-- 저절로 소개한 식당은 관리자가 '소개하기'를 누르지 않아 메뉴를 적을 때가 없었다.
--
-- local_auto_check.sql 다음에 한 번 실행한다. 앱보다 먼저 실행해도 손님 화면은 그대로다.
begin;

-- 비워서 보내면 메뉴를 지운다. 그때는 손님 화면에 업종이 대신 나온다
create function public.admin_set_local_menu(p_id bigint, p_menu text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.local_stores;
  v_menu text := nullif(btrim(p_menu), '');
begin
  perform public.assert_admin();
  if length(v_menu) > 40 then raise exception '대표 메뉴를 40자 안으로 적어 주세요.'; end if;
  select * into s from public.local_stores where id = p_id for update;
  if s.id is null or s.status <> 'shown' then raise exception '지금은 소개 중인 식당이 아닙니다. 새로고침해 주세요.'; end if;
  if s.main_menu is not distinct from v_menu then return; end if;
  update public.local_stores set main_menu = v_menu where id = p_id;
  perform public.write_admin_log('local_menu', p_id, s.store_name, jsonb_build_object('main_menu', s.main_menu), jsonb_build_object('main_menu', v_menu));
end;
$$;

revoke all on function public.admin_set_local_menu(bigint, text) from public, anon, authenticated, service_role;
grant execute on function public.admin_set_local_menu(bigint, text) to authenticated;

select public.accept_security();

commit;

notify pgrst, 'reload schema';

-- 되돌리기: drop function public.admin_set_local_menu(bigint, text);
