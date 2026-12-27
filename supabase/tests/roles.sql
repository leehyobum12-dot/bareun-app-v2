-- 비회원, 회원, 사장님, 관리자가 할 수 있는 일과 할 수 없는 일. run.sh가 실행한다
--
-- 앱이 DB 주소로 요청하는 것과 같은 권한으로 SQL을 실행하고, 끝나면 모두 되돌린다.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
begin;
\o /dev/null
create schema t;
create table t.results (n serial, name text, ok boolean, detail text);

create function t.id(who text) returns uuid language sql stable as $$ select id from public.profiles where email = who || '@example.test' $$;
-- 그 사람이 앱에서 보내는 요청의 정보. admin은 인증 번호까지 넣은 로그인, admin1은 넣지 않은 로그인
create function t.claims(who text) returns jsonb language sql stable as $$
  select case when who = 'anon' then '{"role": "anon"}'::jsonb else jsonb_build_object(
    'sub', t.id(p), 'role', 'authenticated', 'session_id', '5' || substr(t.id(p)::text, 2), 'aal', case who when 'admin' then 'aal2' else 'aal1' end,
    'amr', case who when 'admin' then jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)) else '[]' end) end
  from (select case who when 'admin1' then 'admin' else who end p) x
$$;

-- 그 사람으로 SQL을 실행하고 첫 칸의 값과 바뀐 줄 수를 돌려준다. 실패하면 오류를 돌려주고, 한 일은 되돌린다
create function t.run(who text, command text, out value text, out n bigint, out code text, out message text) language plpgsql as $$
begin
  perform set_config('request.jwt.claims', t.claims(who)::text, true), set_config('request.headers', '{"origin": "https://bareun-restaurant.shop", "x-forwarded-for": "203.0.113.7"}', true);
  perform set_config('role', case who when 'anon' then 'anon' else 'authenticated' end, true);
  if command ~* '^\s*select' then execute command into value; else execute command; end if;
  get diagnostics n = row_count;
  perform set_config('role', 'none', true);
exception when others then
  code := sqlstate; message := sqlerrm; n := 0;
end;
$$;

create function t.ok(name text, passed boolean, detail text default null) returns void language sql as $$ insert into t.results (name, ok, detail) values (name, coalesce(passed, false), detail) $$;
-- 권한이 없거나 규칙에 어긋나서 막혀야 한다. 문법 오류처럼 다른 까닭으로 실패한 것은 막힌 것으로 치지 않는다
create function t.blocked(who text, name text, command text, because text default null) returns void language plpgsql as $$
declare
  r record;
begin
  select * into r from t.run(who, command);
  perform t.ok(who || ' 막힘: ' || name, coalesce(r.code in ('42501', 'P0001', 'PT403', '23514') and (because is null or r.message ~ because), false),
               coalesce(r.code || ' ' || r.message, '실행됨, ' || r.n || '줄'));
end;
$$;
create function t.allowed(who text, name text, command text) returns void language plpgsql as $$
declare
  r record;
begin
  select * into r from t.run(who, command);
  perform t.ok(who || ' 됨: ' || name, r.code is null, r.code || ' ' || r.message);
end;
$$;
-- 오류 없이 끝나도 남의 것은 한 줄도 보이거나 바뀌지 않아야 한다. 권한이 아예 없어도 된다
create function t.nothing(who text, name text, command text) returns void language plpgsql as $$
declare
  r record;
begin
  select * into r from t.run(who, command);
  perform t.ok(who || ' 없음: ' || name, case when r.code is null then r.n = 0 else r.code = '42501' end, coalesce(r.code || ' ' || r.message, r.n || '줄'));
end;
$$;
create function t.sees(who text, name text, command text, expected text) returns void language plpgsql as $$
declare
  r record;
begin
  select * into r from t.run(who, command);
  perform t.ok(who || ' 보임: ' || name, r.code is null and r.value is not distinct from expected, coalesce(r.code || ' ' || r.message, '받은 값 ' || coalesce(r.value, 'null')));
end;
$$;

-- 1. 관리자 기능은 이름으로 모두 찾아 부른다. 새로 만든 것도 저절로 시험한다
do $$
declare
  f record;
  who text;
  r record;
begin
  for f in select p.oid, p.proname, (select string_agg('null::' || format_type(a, null), ', ') from unnest(p.proargtypes) a) args
             from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
              and p.proname ~ '^(admin_|approve_|reject_|monitor_|usage_report|clear_review)' loop
    foreach who in array array['anon', 'other', 'owner', 'admin1'] loop
      select * into r from t.run(who, format('select public.%I(%s)', f.proname, f.args));
      perform t.ok(format('%s 막힘: %s', who, f.proname),
        case when f.proname in ('admin_ping', 'admin_doc_open', 'admin_doc_finished') and who <> 'anon' then r.code is null and r.value = 'false' -- 관리자인지 묻는 기능이라 아니라고 답한다
             else r.code = '42501' or r.code = 'P0001' and r.message ~ '관리자' end, coalesce(r.code || ' ' || r.message, '실행됨'));
    end loop;
  end loop;
end;
$$;
select t.sees('admin', '관리자 확인', 'select public.admin_ping()', 'true');
select t.allowed('admin', '할 일', 'select public.admin_todo()');
select t.sees('admin1', '번호를 넣지 않은 관리자는 관리자가 아님', 'select public.is_admin()', 'false');

-- 2. 앱에 열지 않은 표는 회원도 읽지 못한다
select t.blocked(who, '내부 표 ' || relname, format('select * from public.%I', relname), 'permission denied')
  from pg_class, (values ('anon'), ('other')) w (who)
 where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in ('admin_log', 'access_log', 'admin_activity', 'security_items', 'feedback', 'monitor_checks', 'pipeline_candidates', 'store_facts', 'saved_stores', 'visits', 'owner_checks');
select t.blocked('anon', '표 ' || relname, format('select * from public.%I', relname), 'permission denied')
  from pg_class where relnamespace = 'public'::regnamespace and relname in ('profiles', 'user_health', 'notifications', 'device_tokens', 'owner_verifications', 'ai_chat_consents');

-- 3. 내 정보와 남의 정보
select t.sees('member', '내 건강 정보', 'select diseases[1] from public.user_health', '당뇨');
select t.nothing(who, '남의 건강 정보', 'select id from public.user_health'), t.nothing(who, '남의 건강 정보 지우기', format('delete from public.user_health where id = %L', t.id('member'))),
       t.nothing(who, '남의 알림', 'select id from public.notifications'),
       t.nothing(who, '남의 회원 정보', format('select id from public.profiles where id = %L', t.id('member'))),
       t.nothing(who, '남의 회원 정보 바꾸기', format('update public.profiles set onboarding_completed = false where id = %L', t.id('member')))
  from (values ('other'), ('owner'), ('admin')) w (who);
select t.blocked('other', '남의 이름으로 건강 정보 넣기', format('insert into public.user_health (id, health_data_agreed) values (%L, true)', t.id('owner')), 'row-level security');
select t.blocked('other', '남에게 알림 보내기', format('insert into public.notifications (user_id, title, body) values (%L, ''x'', ''x'')', t.id('member')), 'permission denied');
select t.blocked('member', '알림 글 바꾸기', 'update public.notifications set title = ''x''', 'permission denied');
select t.blocked('other', '남의 기기로 알림 등록', format('insert into public.device_tokens (user_id, token, platform) values (%L, ''https://fcm.googleapis.com/x'', ''web'')', t.id('member')), 'row-level security');
select t.blocked('other', '이상한 알림 주소', format('insert into public.device_tokens (user_id, token, platform) values (%L, ''http://169.254.169.254/'', ''web'')', t.id('other')), 'device_tokens_web_endpoint');

-- 4. 스스로 권한을 올리지 못한다
select t.blocked('other', '내 ' || col || ' 바꾸기', format('update public.profiles set %I = %L where id = %L', col, val, t.id('other')), 'permission denied')
  from (values ('user_type', 'admin'), ('user_type', 'owner'), ('email', 'x@example.test'), ('created_at', '2020-01-01')) v (col, val);

-- 5. 식당: 공개한 것만 보이고, 사장님도 정해진 칸만 고친다
select t.sees(who, '공개한 식당만', format('select count(*) from public.%I where id < 10', tab), '3') from (values ('anon', 'restaurants'), ('other', 'restaurants_public')) v (who, tab);
select t.blocked('anon', '식당 주인 번호', 'select owner_id from public.restaurants', 'permission denied');
select t.nothing('other', '남의 식당 고치기', 'update public.restaurants set phone = ''064-111-2222'' where id = 2');
select t.nothing('other', '주인 없는 식당 고치기', 'update public.restaurants set phone = ''064-111-2222'' where id = 1');
select t.allowed('owner', '내 식당 전화번호', 'update public.restaurants set phone = ''064-111-2222'' where id = 2');
select t.blocked('owner', '내 식당 ' || col, format('update public.restaurants set %I = %L where id = 2', col, val))
  from (values ('certs', '모범음식점'), ('store_name', '새 이름'), ('is_verified', 'true'), ('is_closed', 'true'), ('owner_id', t.id('other')::text), ('is_measurable', 'true'),
               ('main_menu', '당뇨 완치 밥상'), ('main_menu', repeat('가', 41)), ('phone', 'javascript:1'), ('lat', '0')) v (col, val);
select t.blocked('other', '남의 이름으로 식당 만들기', format('insert into public.restaurants (store_name, road_name, lat, lng, owner_id) values (''가짜'', ''제주시 1'', 33.4, 126.5, %L)', t.id('owner')));
select t.blocked('other', '바로 공개되는 식당 만들기', format('insert into public.restaurants (store_name, road_name, lat, lng, owner_id, is_verified) values (''가짜'', ''제주시 1'', 33.4, 126.5, %L, true)', t.id('other')));
select t.blocked('other', '남의 가게 연동', 'select public.claim_restaurant(2)');

-- 6. 심사와 서류
select t.nothing('other', '남의 심사', 'select id from public.owner_verifications'), t.nothing('other', '남의 서류', 'select id from storage.objects'), t.nothing('anon', '서류', 'select id from storage.objects'),
       t.nothing('other', '남의 서류 지우기', 'delete from storage.objects');
select t.nothing('owner', '심사 중인 서류 지우기', 'delete from storage.objects');
select t.blocked('other', '남의 폴더에 올리기', format('insert into storage.objects (bucket_id, name) values (''business_docs'', %L)', t.id('owner') || '/biz/z.png'), 'row-level security');
select t.blocked('owner', '스스로 승인', format('select public.approve_restaurant(%L, now())', (select id from public.owner_verifications where status = 'pending')), '관리자');
select t.blocked('owner', '심사 상태 바꾸기', 'update public.owner_verifications set status = ''approved''', 'permission denied');

-- 7. 사장님 기록은 그 사장님만 본다
select t.allowed('owner', '발주 저장', $$select public.save_supply_order('70000000-0000-4000-8000-000000000001', 2, current_date, '[{"name": "배추", "unit": "kg", "qty": 3, "price": 1000}]')$$);
select t.blocked(who, '남의 가게에 발주 저장', $$select public.save_supply_order('70000000-0000-4000-8000-000000000002', 2, current_date, '[{"name": "배추", "unit": "kg", "qty": 3}]')$$),
       t.blocked(who, '남의 가게 소식 쓰기', $$select public.add_store_news('70000000-0000-4000-8000-000000000003', 2, '가짜 소식')$$),
       t.blocked(who, '남의 가게 닫기', $$select public.disconnect_store(2, 'close')$$)
  from (values ('other'), ('admin')) w (who);

-- 7-1. 로그인한 곳: 관리자는 자기 로그인만 보고 끊는다
select t.sees('admin', '로그인한 곳 두 군데', 'select jsonb_array_length(public.admin_sessions())', '2');
select t.sees('admin', '지금 쓰는 곳이 맨 위', 'select public.admin_sessions() -> 0 ->> ''current''', 'true');
select t.blocked('admin', '지금 쓰는 곳을 끊기', format('select public.admin_end_session(%L)', '5' || substr(t.id('admin')::text, 2)), '지금 쓰는');
select t.sees('admin', '회원의 로그인은 끊지 못함', format('select public.admin_end_session(%L)', '5' || substr(t.id('member')::text, 2)), 'false');
select t.ok('회원의 로그인이 남아 있음', exists (select 1 from auth.sessions where user_id = t.id('member')));
select t.sees('admin', '휴대폰의 로그인 끊기', 'select public.admin_end_session(''6a000000-0000-4000-8000-000000000001'')', 'true');

-- 7-2. 지역별 식당 수는 미리 세어 둔 것을 준다
update public.restaurants set province = '제주특별자치도', sigungu = '제주시' where id in (1, 2);
select public.refresh_regions();
select t.sees('anon', '지역별 식당 수', 'select public.store_regions() -> 0 ->> ''count''', '2');
update public.restaurants set is_closed = true where id = 1;
select t.sees('anon', '다시 세기 전에는 세어 둔 수', 'select public.store_regions() -> 0 ->> ''count''', '2');
select public.refresh_regions();
select t.sees('anon', '다시 센 뒤의 수', 'select public.store_regions() -> 0 ->> ''count''', '1');

-- 8. 비회원 요청은 앱에서 온 것만 받는다
do $$
declare
  o record;
  code text;
begin
  for o in select * from (values ('https://bareun-restaurant.shop', true), ('https://evil.example', false), ('https://bareun-x-bateam.vercel.app.evil.example', false), (null, false)) v (origin, fine) loop
    code := null;
    begin
      perform set_config('request.headers', jsonb_build_object('origin', o.origin)::text, true), set_config('request.path', '/restaurants', true), set_config('role', 'anon', true);
      perform api_guard.check_request();
      perform set_config('role', 'none', true);
    exception when others then code := sqlstate;
    end;
    perform t.ok(format('비회원 요청 %s: %s', case when o.fine then '받음' else '거절' end, coalesce(o.origin, '출처 없음')), code is not distinct from case when not o.fine then 'PT403' end, code);
  end loop;
end;
$$;

-- 9. 로그인한 사람이 만든 표와 함수가 지켜야 할 것
select t.ok('표에 줄 단위 보호(RLS)가 켜져 있음: ' || relname, relrowsecurity) from pg_class c
 where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e');
select t.ok('높은 권한으로 도는 함수가 찾는 곳을 정해 둠: ' || proname, exists (select 1 from unnest(proconfig) s where s like 'search_path=%')) from pg_proc p
 where pronamespace = 'public'::regnamespace and prosecdef and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e');
select t.ok('보관함이 공개되지 않음: ' || id, not public) from storage.buckets;

\o
select '✗ ' || name || coalesce('  (' || detail || ')', '') from t.results where not ok order by n;
select count(*) filter (where ok) || '/' || count(*) || ' 통과' from t.results;
select count(*) > 0 as failed from t.results where not ok \gset
rollback;
\if :failed
  do $$ begin raise exception '위의 ✗를 확인하세요.'; end $$;
\endif
