-- 보안 자동 점검: 낯선 곳의 관리자 접속, 관리자와 인증 기기의 변화, 새로 열린 권한을 5분마다 찾아 알린다
-- access_log.sql 다음에 실행하고, 이어서 monitor 함수와 앱을 배포한다. monitor가 security_sweep을 불러 새로 찾은 것을 알린다.
--
-- 이 파일 뒤로 DB를 바꾸는 파일은 끝에서 select public.accept_security(); 를 부른다.
-- 그러면 그 파일이 일부러 바꾼 것은 알리지 않는다. 빠뜨려도 '확인할 변화'로 한 번 알릴 뿐 다른 문제는 없다.
begin;

-- 1. 알고 있는 것과 새로 생긴 것
create table public.security_items (
  key text primary key,
  kind text not null,
  name text not null,
  state text not null default 'new' check (state in ('ok', 'new', 'gone')), -- 아는 것, 새로 생긴 것, 있어야 하는데 없어진 것
  at timestamptz not null default now(),
  told boolean not null default false -- 알림을 보냈는지
);
alter table public.security_items enable row level security;
revoke all on public.security_items from public, anon, authenticated, service_role;

-- 2. 지금 열려 있는 것과 지키는 것의 목록. PostGIS처럼 확장 기능이 만든 것은 뺀다
create function public.security_snapshot()
returns table (key text, kind text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  with roles (role, who) as (values ('anon', 'anon'), ('authenticated', 'member')),
  tables as (
    select c.oid, c.relname::text as relname, c.relkind, c.relrowsecurity from pg_catalog.pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
       and not exists (select 1 from pg_catalog.pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
  ),
  functions as (
    select p.oid, p.proname::text as proname, p.oid::regprocedure::text as sig, md5(pg_get_functiondef(p.oid)) as body from pg_catalog.pg_proc p
     where p.pronamespace in ('public'::regnamespace, to_regnamespace('api_guard')) and p.prokind = 'f'
       and not exists (select 1 from pg_catalog.pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  )
  select 'admin:' || p.id, 'admin', coalesce(left(p.nickname, 20), '이름 없음') from public.profiles p where p.user_type = 'admin'
  union all
  select 'factor:' || f.id, 'factor', coalesce(left(f.friendly_name, 20), '이름 없음')
    from auth.mfa_factors f join public.profiles p on p.id = f.user_id and p.user_type = 'admin' where f.status::text = 'verified'
  union all
  select 'open_table:' || t.relname, 'open_table', t.relname from tables t where t.relkind in ('r', 'p') and not t.relrowsecurity
  union all
  select 'open_bucket:' || b.id, 'open_bucket', b.id from storage.buckets b where b.public
  union all
  -- 표마다 할 수 있는 일. 몇 칸만 열어 둔 것도 센다
  select concat_ws(':', r.who || '_table', t.relname, a.act), r.who || '_table', t.relname || ' ' || a.label
    from roles r cross join tables t cross join (values ('SELECT', '보기'), ('INSERT', '넣기'), ('UPDATE', '고치기'), ('DELETE', '지우기'), ('TRUNCATE', '비우기')) a (act, label)
   where case when a.act in ('DELETE', 'TRUNCATE') then has_table_privilege(r.role, t.oid, a.act) else has_any_column_privilege(r.role, t.oid, a.act) end
     and not (r.role = 'authenticated'
              and case when a.act in ('DELETE', 'TRUNCATE') then has_table_privilege('anon', t.oid, a.act) else has_any_column_privilege('anon', t.oid, a.act) end)
  union all
  select concat_ws(':', r.who || '_function', f.sig), r.who || '_function', f.proname
    from roles r cross join functions f
   where has_function_privilege(r.role, f.oid, 'EXECUTE') and not (r.role = 'authenticated' and has_function_privilege('anon', f.oid, 'EXECUTE'))
  union all
  -- 규칙의 내용이 바뀌면 다른 것으로 본다
  select concat_ws(':', 'policy', p.schemaname, p.tablename, p.policyname, md5(concat_ws('|', p.permissive, p.roles::text, p.cmd, p.qual, p.with_check))),
         'policy', p.tablename || ' ' || p.policyname
    from pg_catalog.pg_policies p where p.schemaname in ('public', 'storage')
  union all
  -- 관리자인지, 누구인지, 앱에서 온 요청인지 가리는 함수와 이 점검 자신
  select concat_ws(':', 'core', f.sig, f.body), 'core', f.proname
    from functions f
   where f.proname in ('is_admin', 'assert_admin', 'get_jwt_uid', 'check_request', 'protect_privilege_change', 'record_access', 'write_admin_log',
                       'protect_access_log', 'security_snapshot', 'security_sweep', 'note_new_place')
  union all
  -- 저장과 삭제를 막는 장치(트리거). 꺼진 것은 없는 것으로 본다
  select concat_ws(':', 'guard', c.relname, t.tgname), 'guard', c.relname || ' ' || t.tgname
    from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid = t.tgrelid
   where c.relnamespace = 'public'::regnamespace and not t.tgisinternal and t.tgenabled <> 'D'
  union all
  select 'guard:check_request', 'guard', 'check_request'
   where exists (select 1 from pg_catalog.pg_db_role_setting s, unnest(s.setconfig) c where c = 'pgrst.db_pre_request=api_guard.check_request');
$$;

-- 3. 일부러 바꾼 것을 아는 것으로 적는다. 이미 새로 찾아 둔 것은 사람이 확인할 때까지 그대로 둔다
create function public.accept_security()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.security_items (key, kind, name, state, told)
  select s.key, s.kind, s.name, 'ok', true from public.security_snapshot() s
  on conflict (key) do nothing;
  delete from public.security_items i
   where i.state = 'ok' and i.kind not in ('meta', 'enter') and not exists (select 1 from public.security_snapshot() s where s.key = i.key);
$$;

-- 4. 처음 보는 기기나 인터넷에서 관리자 화면에 들어온 것
create function public.device_family(p_agent text)
returns text
language sql
immutable
set search_path = ''
as $$
  -- src/domains/admin/lib/usageFormat.js의 deviceLabel과 같은 순서
  select coalesce(nullif(concat_ws(' · ',
    case when p_agent ~ 'iPhone|iPad' then 'iPhone · iPad' when p_agent ~ 'Android' then 'Android' when p_agent ~ 'Windows' then 'Windows'
         when p_agent ~ 'Mac OS' then 'Mac' when p_agent ~ 'Linux|CrOS' then 'Linux' end,
    case when p_agent ~ 'SamsungBrowser' then '삼성 인터넷' when p_agent ~ 'Edg' then 'Edge' when p_agent ~ 'Whale' then '웨일'
         when p_agent ~ 'Firefox|FxiOS' then 'Firefox' when p_agent ~ 'Chrome|CriOS' then 'Chrome' when p_agent ~ 'Safari' then 'Safari' end), ''),
    '브라우저가 아닌 프로그램');
$$;

-- 통신사는 같은 기기의 주소를 자주 바꾸므로 앞부분만 견준다
create function public.network_of(p_ip text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  return host(network(set_masklen(p_ip::inet, case family(p_ip::inet) when 4 then 16 else 32 end)));
exception when others then
  return '알 수 없음';
end;
$$;

create function public.note_new_place()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device boolean;
  v_net boolean;
begin
  select coalesce(bool_or(public.device_family(o.device) = public.device_family(new.device)), false),
         coalesce(bool_or(public.network_of(o.ip) = public.network_of(new.ip)), false)
    into v_device, v_net
    from public.access_log o where o.admin_id = new.admin_id and o.action = 'enter' and o.id <> new.id;
  if not (v_device and v_net) then
    insert into public.security_items (key, kind, name)
    values ('enter:' || new.id, 'enter', public.device_family(new.device) || ', '
            || case when v_net then '처음 보는 기기' when v_device then '처음 보는 인터넷' else '처음 보는 기기와 인터넷' end)
    on conflict (key) do nothing;
  end if;
  return null;
exception when others then
  raise warning '낯선 접속 확인 실패: %', sqlstate; -- 확인하지 못해도 관리자 화면은 열려야 한다
  return null;
end;
$$;
create trigger tr_note_new_place after insert on public.access_log
  for each row when (new.action = 'enter') execute function public.note_new_place();

-- 들어온 기록은 로그인마다 한 번이었다. 로그인을 훔쳐 다른 곳에서 쓰면 남지 않으므로, 인터넷이 바뀔 때도 남긴다
alter table public.admin_activity add column nets text[] not null default '{}';
create or replace function public.admin_ping()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session constant uuid := (auth.jwt() ->> 'session_id')::uuid;
  v_net constant text := public.network_of(public.request_ip());
  v_seen boolean;
begin
  if not public.is_admin() then return false; end if;
  select v_net = any (nets) into v_seen from public.admin_activity where session_id = v_session;
  insert into public.admin_activity as t (session_id, nets) values (v_session, array[v_net])
  on conflict (session_id) do update set seen_at = now(), nets = case when v_net = any (t.nets) then t.nets else t.nets || v_net end;
  if v_seen is not true then perform public.record_access('enter'); end if;
  delete from public.admin_activity where seen_at < now() - interval '1 day';
  return true;
end;
$$;

-- 5. 견주고, 아직 알리지 않은 것을 돌려준다
create function public.security_sweep()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_out jsonb;
  v_keys text[]; -- 지금 있는 것
begin
  perform pg_advisory_xact_lock(hashtext('security_sweep'));
  with seen as (select * from public.security_snapshot()),
  -- 지키는 장치는 늘어나도 알릴 일이 아니다
  added as (
    insert into public.security_items (key, kind, name, state, told)
    select s.key, s.kind, s.name, case when s.kind = 'guard' then 'ok' else 'new' end, s.kind = 'guard' from seen s
    on conflict (key) do update set state = 'ok' where security_items.state = 'gone'
  )
  select array_agg(key) into v_keys from seen;

  -- 있어야 하는 것이 없어지면 알리고, 열려 있던 것이 닫히면 지운다
  update public.security_items i set state = 'gone', at = now(), told = false
   where i.state = 'ok' and i.kind in ('factor', 'guard') and i.key <> all (v_keys);
  delete from public.security_items i
   where i.state <> 'gone' and i.kind not in ('meta', 'enter') and i.key <> all (v_keys);

  with told as (update public.security_items set told = true where not told and state <> 'ok' returning kind, name, state, at)
  select coalesce(jsonb_agg(to_jsonb(told) order by at, kind, name), '[]') into v_out from told;
  insert into public.security_items (key, kind, name, state, told) values ('meta:swept', 'meta', '마지막 점검', 'ok', true)
  on conflict (key) do update set at = now();
  return v_out;
end;
$$;

-- 6. 관리자 화면: 확인할 변화를 보고, 아는 일이면 지운다
create function public.admin_security()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'swept_at', (select at from public.security_items where key = 'meta:swept'),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'kind', kind, 'name', name, 'state', state, 'at', at) order by at desc, kind, name), '[]')
                from public.security_items where state <> 'ok'));
end;
$$;

create function public.admin_accept_security(p_keys text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_names text;
  v_n integer;
begin
  perform public.assert_admin();
  -- 화면에서 본 것만 확인한다. 그사이 새로 생긴 것은 남는다
  select count(*), left(string_agg(name, ', ' order by name), 300) into v_n, v_names
    from public.security_items where key = any (p_keys) and state <> 'ok';
  if v_n = 0 then return; end if;
  delete from public.security_items where key = any (p_keys) and (state = 'gone' or (state = 'new' and kind = 'enter'));
  update public.security_items set state = 'ok', told = true where key = any (p_keys) and state = 'new';
  perform public.write_admin_log('security_ok', null, '변화 ' || v_n || '가지', null, null, v_names);
end;
$$;

-- 7. 할 일과 아침 요약에 더한다. 나머지는 slack_summary.sql과 같다
do $$
declare
  c_old constant text := $q$'incidents', (select jsonb_build_object($q$;
  v_def text := pg_get_functiondef('public.todo_items()'::regprocedure);
begin
  if strpos(v_def, c_old) = 0 then
    raise exception 'todo_items가 예상과 다릅니다. slack_summary.sql과 비교해 주세요.';
  end if;
  execute replace(v_def, c_old, $q$'security', (select jsonb_build_object('n', count(*), 'since', min(at)) from public.security_items where state <> 'ok'),
    $q$ || c_old);
end;
$$;

revoke all on function public.security_snapshot(), public.accept_security(), public.device_family(text), public.network_of(text), public.note_new_place(),
  public.security_sweep(), public.admin_security(), public.admin_accept_security(text[]) from public, anon, authenticated, service_role;
grant execute on function public.security_sweep() to service_role;
grant execute on function public.admin_security(), public.admin_accept_security(text[]) to authenticated;

-- 8. 지금 상태를 아는 것으로 적고 시작한다
select public.accept_security();
insert into public.security_items (key, kind, name, state, told) values ('meta:swept', 'meta', '마지막 점검', 'ok', true);

commit;

notify pgrst, 'reload schema';

-- 되돌리기: monitor 함수와 앱을 먼저 되돌린 뒤 실행한다.
--   access_log.sql 5번의 admin_ping과 slack_summary.sql 1번의 todo_items를 create or replace로 다시 실행한다.
--   drop trigger tr_note_new_place on public.access_log;
--   drop function public.note_new_place(), public.security_sweep(), public.admin_security(), public.admin_accept_security(text[]), public.accept_security(),
--     public.security_snapshot(), public.device_family(text), public.network_of(text);
--   drop table public.security_items; alter table public.admin_activity drop column nets;
