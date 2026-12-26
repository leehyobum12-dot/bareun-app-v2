-- 관리자 계정이 로그인되어 있는 곳을 보여 주고 하나씩 로그아웃시킨다. region_cache.sql 다음, 화면을 배포하기 전에 한 번 실행한다.
-- 자기 계정의 로그인만 보고 끊을 수 있다. 끊은 로그인은 is_admin()이 바로 막는다 (admin_two_step.sql).
begin;

create function public.admin_sessions()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform public.assert_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'device', s.user_agent, 'ip', host(s.ip), 'since', s.created_at,
        'seen', greatest(s.created_at, s.refreshed_at at time zone 'utc', a.seen_at),
        'verified', s.aal::text = 'aal2', -- 인증 번호까지 넣은 로그인
        'current', s.id = (auth.jwt() ->> 'session_id')::uuid
      ) order by s.id = (auth.jwt() ->> 'session_id')::uuid desc, greatest(s.created_at, s.refreshed_at at time zone 'utc', a.seen_at) desc), '[]')
      from auth.sessions s left join public.admin_activity a on a.session_id = s.id
     where s.user_id = public.get_jwt_uid()
  );
end;
$$;

-- 끊었으면 true, 그사이 이미 끊긴 로그인이면 false
create function public.admin_end_session(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_device text;
begin
  perform public.assert_admin();
  if p_id = (auth.jwt() ->> 'session_id')::uuid then
    raise exception '지금 쓰는 기기는 여기에서 로그아웃할 수 없습니다.';
  end if;
  delete from auth.sessions where id = p_id and user_id = public.get_jwt_uid()
  returning public.device_family(user_agent) into v_device;
  if not found then return false; end if;
  delete from public.admin_activity where session_id = p_id;
  perform public.write_admin_log('session_end', null, v_device);
  return true;
end;
$$;
revoke all on function public.admin_sessions(), public.admin_end_session(uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_sessions(), public.admin_end_session(uuid) to authenticated;

select public.accept_security();

commit;

notify pgrst, 'reload schema';

-- 되돌리기 (화면을 먼저 이전 판으로 되돌린다): drop function public.admin_sessions(), public.admin_end_session(uuid);
