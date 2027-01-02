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
 where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in ('admin_log', 'access_log', 'admin_activity', 'security_items', 'feedback', 'monitor_checks', 'pipeline_candidates', 'store_facts', 'menu_tips', 'hour_tips', 'saved_stores', 'visits', 'owner_checks');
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
       t.blocked(who, '남의 가게 행사 쓰기', $$select public.add_store_event('71000000-0000-4000-8000-000000000001', 2, jsonb_build_object('kind', 'price', 'menu', '갈치조림', 'regular', 15000, 'price', 13000, 'until', (now() at time zone 'Asia/Seoul')::date + 7))$$),
       t.blocked(who, '남의 가게 닫기', $$select public.disconnect_store(2, 'close')$$)
  from (values ('other'), ('admin')) w (who);

-- 직원, 재고, 가계부도 그 사장님만 보고 쓴다
select t.allowed('owner', '직원 저장', $$select public.save_owner_staff('71000000-0000-4000-8000-000000000001', 2, '{"name": "민지", "role": "홀", "payType": "hour", "pay": 10700, "start": "10:00", "end": "15:00", "rest": 30}')$$);
select t.allowed('owner', '근무 저장', $$select public.save_owner_shift('71000000-0000-4000-8000-000000000002', '71000000-0000-4000-8000-000000000001', current_date, '22:00', '02:00', 30)$$);
select t.allowed('owner', '급여 기록', $$select public.save_owner_pay('71000000-0000-4000-8000-000000000003', '71000000-0000-4000-8000-000000000001', to_char(current_date, 'YYYY-MM'), 100000, current_date)$$);
select t.allowed('owner', '재고 저장', $$select public.save_owner_stock(2, '[{"name": "양파", "unit": "15kg 망", "qty": 2}, {"name": "양 파", "unit": "15kg 망", "qty": 3}]')$$);
select t.allowed('owner', '가계부 저장', $$select public.save_owner_entry('71000000-0000-4000-8000-000000000004', 2, current_date, 'card', 350000, '')$$);
select t.sees('owner', '내 직원과 기록', $$select concat_ws(' ', jsonb_array_length(t -> 'staff'), jsonb_array_length(t -> 'shifts'), jsonb_array_length(t -> 'pays'), jsonb_array_length(t -> 'stock'), t #>> '{ledger,0,kind}') from public.my_store_team(2) t$$, '1 1 1 1 sales');
select t.sees(who, '남의 직원과 장부는 비어 있음', $$select concat_ws(' ', jsonb_array_length(t -> 'staff'), jsonb_array_length(t -> 'shifts'), jsonb_array_length(t -> 'pays'), jsonb_array_length(t -> 'stock'), jsonb_array_length(t -> 'ledger')) from public.my_store_team(2) t$$, '0 0 0 0 0')
  from (values ('other'), ('admin')) w (who);
select t.blocked(who, '남의 가게에 직원 넣기', $$select public.save_owner_staff('71000000-0000-4000-8000-000000000009', 2, '{"name": "가짜", "payType": "hour", "pay": 1}')$$),
       t.blocked(who, '남의 직원 근무 넣기', $$select public.save_owner_shift('71000000-0000-4000-8000-000000000008', '71000000-0000-4000-8000-000000000001', current_date, '10:00', '12:00', 0)$$),
       t.blocked(who, '남의 직원 급여 넣기', $$select public.save_owner_pay('71000000-0000-4000-8000-000000000007', '71000000-0000-4000-8000-000000000001', '2026-12', 1, current_date)$$),
       t.blocked(who, '남의 가게 재고 넣기', $$select public.save_owner_stock(2, '[{"name": "양파", "unit": "kg", "qty": 1}]')$$),
       t.blocked(who, '남의 가게 장부 넣기', $$select public.save_owner_entry('71000000-0000-4000-8000-000000000006', 2, current_date, 'card', 1, '')$$)
  from (values ('other'), ('admin')) w (who);
select t.nothing(who, '남의 직원 지우기', $$select public.delete_owner_staff('71000000-0000-4000-8000-000000000001')$$) from (values ('anon')) w (who);
select t.allowed('other', '남의 것 지우기는 아무 일도 없음', $$select public.delete_owner_staff('71000000-0000-4000-8000-000000000001'), public.delete_owner_shift('71000000-0000-4000-8000-000000000002'), public.delete_owner_pay('71000000-0000-4000-8000-000000000003'), public.delete_owner_stock(2, '양파|15kg망'), public.delete_owner_entry('71000000-0000-4000-8000-000000000004')$$);
select t.sees('owner', '지워지지 않음', $$select concat_ws(' ', jsonb_array_length(t -> 'staff'), jsonb_array_length(t -> 'shifts'), jsonb_array_length(t -> 'pays'), jsonb_array_length(t -> 'stock'), jsonb_array_length(t -> 'ledger')) from public.my_store_team(2) t$$, '1 1 1 1 1');
select t.blocked('owner', '이름에 전화번호', $$select public.save_owner_staff('71000000-0000-4000-8000-000000000005', 2, '{"name": "010-1234-5678", "payType": "hour", "pay": 10700}')$$, '적지 말아');
select t.blocked('owner', '쉰 시간이 일한 시간보다 김', $$select public.save_owner_shift('71000000-0000-4000-8000-00000000000a', '71000000-0000-4000-8000-000000000001', current_date, '10:00', '11:00', 60)$$, '쉰 시간');
select t.blocked('owner', '표를 바로 읽기', 'select * from public.owner_staff', 'permission denied'), t.blocked('owner', '장부 표를 바로 읽기', 'select * from public.owner_ledger', 'permission denied');

-- 손님이 눌러서 알려 준 영업시간과 쉬는 날
create function t.hour(args text, store int default 1) returns text language sql as $$ select format('select public.tell_hours(%s, %s)', store, args) $$;
select t.blocked('anon', '영업시간 알려 주기', t.hour($$'11:00~21:00'$$), 'permission denied');
select t.allowed('member', '영업시간과 쉬는 날 알려 주기', t.hour($$'11:00~21:00', '12'$$));
select t.sees('anon', '한 사람이 알려 준 시간', $$select public.store_board(1) #>> '{facts,hour_tips,hours,people}'$$, '1');
select t.sees('anon', '남이 알려 준 것이 내 것으로 보이지 않음', $$select public.store_board(1) #>> '{facts,my_hours}'$$, null);
select t.allowed('other', '같은 시간', t.hour($$'11:00~21:00'$$)), t.allowed('owner', '한 사람만 다른 시간', t.hour($$'09:00~24:00', 'none'$$));
select t.sees('anon', '두 사람이 같으면 그 시간', $$select public.store_board(1) #> '{facts,hour_tips,hours}'$$, '{"value": "11:00~21:00", "people": 2}');
select t.allowed('other', '내가 알려 준 시간 지우기', t.hour($$''$$));
select t.sees('member', '남이 지워도 내 것은 그대로', $$select public.store_board(1) #>> '{facts,my_hours,closed}'$$, '12');
select t.blocked('other', '받지 않는 값: ' || args, t.hour(args), '확인해 주세요')
  from (values ($$'11시~21시'$$), ($$'25:00~26:00'$$), ($$'11:00~11:00'$$), ($$null, '21'$$), ($$null, '11'$$), ($$null, '0123456'$$), ($$null, '월'$$)) v (args);

-- 근태 표시와 사장님 일정
select t.allowed('owner', '근태 표시', $$select public.save_owner_mark('71000000-0000-4000-8000-000000000001', (now() at time zone 'Asia/Seoul')::date + 3, 'leave')$$);
select t.allowed('owner', '내 일정 저장', $$select public.save_owner_event('72000000-0000-4000-8000-000000000001', 2, (now() at time zone 'Asia/Seoul')::date + 1, '15:00', '세무 상담')$$);
select t.sees('owner', '내 근태와 일정', $$select concat_ws(' ', c #>> '{marks,0,kind}', c #>> '{events,0,title}') from public.my_store_calendar(2) c$$, 'leave 세무 상담');
select t.sees(who, '남의 근태와 일정은 비어 있음', $$select concat_ws(' ', jsonb_array_length(c -> 'marks'), jsonb_array_length(c -> 'events')) from public.my_store_calendar(2) c$$, '0 0')
  from (values ('other')) w (who);
select t.blocked(who, '남의 직원 근태 적기', $$select public.save_owner_mark('71000000-0000-4000-8000-000000000001', current_date, 'off')$$),
       t.blocked(who, '남의 가게에 일정 넣기', $$select public.save_owner_event('72000000-0000-4000-8000-000000000009', 2, current_date, null, '가짜')$$)
  from (values ('anon'), ('other')) w (who);
select t.allowed('other', '남의 일정 지우기는 아무 일도 없음', $$select public.delete_owner_event('72000000-0000-4000-8000-000000000001')$$);
select t.sees('owner', '일정이 남아 있음', $$select jsonb_array_length(c -> 'events') from public.my_store_calendar(2) c$$, '1');
select t.blocked('owner', '근태 표를 바로 읽기', 'select * from public.owner_marks', 'permission denied'), t.blocked('owner', '일정 표를 바로 읽기', 'select * from public.owner_events', 'permission denied');

-- 손님이 알려 준 메뉴와 가격. 두 사람이 같으면 people이 2가 된다
create function t.tip(tips text, store int default 1) returns text language sql as $$ select format('select public.tell_menu(%s, %L)', store, tips) $$;
select t.blocked('anon', '메뉴 알려 주기', t.tip('[{"name": "고기국수", "price": 9000}]'), 'permission denied');
select t.allowed('member', '메뉴 알려 주기', t.tip('[{"name": "고기국수", "price": 9000}, {"name": "비빔국수", "price": 8000}]'));
select t.sees('anon', '한 사람이 알려 준 가격', $$select public.store_board(1) #>> '{facts,tips,0,people}'$$, '1');
select t.sees('anon', '남이 알려 준 것이 내 것으로 보이지 않음', $$select public.store_board(1) #>> '{facts,my_tips}'$$, null);
select t.sees('member', '내가 알려 준 가격', $$select public.store_board(1) #>> '{facts,my_tips,0,price}'$$, '9000');
select t.allowed('other', '띄어 쓴 같은 메뉴', t.tip('[{"name": "고기 국수", "price": 9000}]')), t.allowed('owner', '한 사람만 다른 가격', t.tip('[{"name": "고기국수", "price": 12000}]'));
select t.sees('anon', '두 사람이 같으면 그 가격', $$select (public.store_board(1) #> '{facts,tips,0}') - 'name'$$, '{"price": 9000, "people": 2}');
select t.allowed('other', '내가 알려 준 것 지우기', t.tip('[{"name": "고기국수", "price": null}]'));
select t.sees('member', '남이 지워도 내 것은 그대로', $$select jsonb_array_length(public.store_board(1) #> '{facts,my_tips}')$$, '2');
select t.blocked('other', '메뉴에 적을 수 없는 것: ' || tips, t.tip(tips), because) from (values
  ('[]', '적어 주세요'), ('{}', '적어 주세요'), ('null', '적어 주세요'), ('[{"name": "", "price": 9000}]', '20자'), ('[{"name": "010-1234-5678", "price": 9000}]', '한국어나 영어'), ('[{"name": "a.com", "price": 9000}]', '한국어나 영어'),
  ('[{"name": "<b>국수</b>", "price": 9000}]', '한국어나 영어'), ('[{"name": "당뇨 완치 밥상", "price": 9000}]', '병을'), ('[{"name": "국수", "price": 10}]', '가격'), ('[{"name": "국수", "price": "9천"}]', '가격'),
  ('[{"name": "국수", "price": 990001}]', '가격')) v (tips, because);
select t.blocked('other', '숨긴 식당의 메뉴', t.tip('[{"name": "국수", "price": 9000}]', 3), '찾을 수 없');
select t.blocked('other', '한 번에 13개', t.tip((select jsonb_agg(jsonb_build_object('name', '국수' || i, 'price', 9000)) from generate_series(1, 13) i)::text), '적어 주세요');
insert into public.menu_tips (restaurant_id, user_id, name, name_key, price) select 2, t.id('other'), '국수' || i, '국수' || i, 9000 from generate_series(1, 20) i;
select t.blocked('other', '한 식당에 21개', t.tip('[{"name": "만두", "price": 9000}]', 2), '20개까지'), t.allowed('other', '알려 준 가격 고치기', t.tip('[{"name": "국수 1", "price": 9500}]', 2));
insert into public.restaurants (id, store_name, region, road_name, lat, lng, is_verified, is_closed) overriding system value select 200 + i, '식당' || i, '제주시', '제주시 ' || i, 33.4, 126.3, true, false from generate_series(1, 10) i;
insert into public.menu_tips (restaurant_id, user_id, name, name_key, price) select 200 + i, t.id('owner'), '국수', '국수', 9000 from generate_series(1, 9) i;
select t.blocked('owner', '하루에 11곳', t.tip('[{"name": "국수", "price": 9000}]', 210), '10곳까지');
update public.menu_tips set told_at = now() - interval '2 years' where restaurant_id = 201;
select t.sees('anon', '오래된 가격은 보이지 않음', $$select public.store_board(201) #>> '{facts,tips}'$$, null);
select t.allowed('admin', '알려 준 메뉴 숨기기', format('select public.admin_hide_menu_tip(%s, true)', (select id from public.menu_tips where price = 12000)));
select t.sees('admin', '알려 준 사람은 관리자에게도 보이지 않음', $$select public.admin_menu_tips(1) #> '{0}' ? 'user_id'$$, 'false');
select t.sees('anon', '숨긴 가격은 보이지 않음', $$select public.store_board(1) #>> '{facts,tips}' like '%12000%'$$, 'false');
insert into public.store_facts (restaurant_id, off) values (1, true);
select t.sees('anon', '내려 달라고 한 식당', $$select public.store_board(1) ->> 'facts'$$, '{"off": true}'), t.blocked('member', '내려 달라고 한 식당의 메뉴', t.tip('[{"name": "국수", "price": 9000}]'), '찾을 수 없');

-- 7-0. 가게 행사: 사장님이 올리면 누구나 보고, 숨기거나 끝나면 보이지 않는다
create function t.event(n int, patch jsonb default '{}') returns text language sql as $$
  select format('select public.add_store_event(%L, 2, %L)', '72000000-0000-4000-8000-00000000000' || n,
    jsonb_build_object('kind', 'price', 'menu', '갈치조림', 'regular', 15000, 'price', 13000, 'until', (now() at time zone 'Asia/Seoul')::date + 7) || patch)
$$;
select t.blocked('owner', '행사에 적을 수 없는 것: ' || patch, t.event(1, patch::jsonb), because) from (values
  ('{"price": 15000}', '평소 값보다'), ('{"menu": ""}', '메뉴 이름'), ('{"note": "당뇨 완치"}', '병을'), ('{"until": "2000-01-01"}', '끝나는 날'),
  ('{"from": "15:00", "to": "13:00"}', '시간'), ('{"kind": "extra"}', '더 드리는')) v (patch, because);
select t.allowed('owner', '행사 올리기', t.event(1));
select t.allowed('owner', '같은 번호로 다시 눌러도 하나', t.event(1));
select t.sees('anon', '손님이 보는 행사', 'select jsonb_array_length(public.store_events_now(2))', '1');
select t.sees('anon', '저장 목록에 붙는 행사', $$select public.stores_with_events() #>> '{2,menu}'$$, '갈치조림');
select t.blocked('anon', '행사 표 바로 읽기', 'select * from public.store_events', 'permission denied');
select t.sees('admin', '관리자가 보는 행사', 'select jsonb_array_length(public.admin_store_events(2))', '1');
select t.allowed('admin', '행사 숨기기', $$select public.admin_hide_event('72000000-0000-4000-8000-000000000001', true)$$);
select t.sees('anon', '숨긴 행사는 보이지 않음', 'select jsonb_array_length(public.store_events_now(2))', '0');
select t.sees('owner', '사장님에게는 숨김으로 보임', $$select public.my_store_events(2) #>> '{0,hidden}'$$, 'true');
select t.allowed('other', '남의 행사 지우기는 아무 일도 없음', $$select public.delete_store_event('72000000-0000-4000-8000-000000000001')$$);
select t.sees('owner', '남이 지워도 남아 있음', 'select jsonb_array_length(public.my_store_events(2))', '1');
select t.allowed('owner', '내 행사 지우기', $$select public.delete_store_event('72000000-0000-4000-8000-000000000001')$$);
select t.allowed('owner', '행사 3개', t.event(n)) from generate_series(2, 4) n;
select t.blocked('owner', '행사 4개째', t.event(5), '3개까지');
delete from public.store_events;

-- 7-1. 로그인한 곳: 관리자는 자기 로그인만 보고 끊는다
select t.sees('admin', '로그인한 곳 두 군데', 'select jsonb_array_length(public.admin_sessions())', '2');
select t.sees('admin', '지금 쓰는 곳이 맨 위', 'select public.admin_sessions() -> 0 ->> ''current''', 'true');
-- 문제 예측은 관리자만 보고, 값이 하나도 없는 새 DB에서도 열린다
select t.blocked('member', '문제 예측', 'select public.admin_risks()');
select t.blocked('admin1', '인증 번호 없이 문제 예측', 'select public.admin_risks()');
select t.sees('admin', '문제 예측의 가장 큰 표 세 개', 'select jsonb_array_length(public.admin_risks() -> ''tables'')', '3');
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
-- 예약 작업은 식당이 달라진 때만 센다
update public.region_cache set regions = '[{"count": 9}]', counted_at = now(),
  changes = (select n_tup_ins + n_tup_upd + n_tup_del from pg_stat_all_tables where relid = 'public.restaurants'::regclass);
select public.refresh_changed_regions();
select t.sees('anon', '달라진 것이 없으면 다시 세지 않음', 'select public.store_regions() -> 0 ->> ''count''', '9');
update public.region_cache set changes = -1;
select public.refresh_changed_regions();
select t.sees('anon', '달라졌으면 다시 셈', 'select public.store_regions() -> 0 ->> ''count''', '1');

-- 7-2. 전국 검색은 공개된 식당만, 낱말이 모두 든 곳만 준다
select t.sees('anon', '전국 검색', $$select string_agg(store_name, ',') from public.search_stores('[["없는말", "사장님"], ["한림읍"]]')$$, '사장님 식당');
select t.sees('anon', '두 글자와 한 글자 검색', $$select count(*) from public.search_stores('[["식당"], ["사"]]') where id = 2$$, '1');
select t.sees('anon', '숨긴 식당은 검색되지 않음', $$select count(*) from public.search_stores('[["숨긴"]]')$$, '0');
select t.sees('anon', '문 닫은 식당은 검색되지 않음', $$select count(*) from public.search_stores('[["열린"]]')$$, '0');
select t.sees('anon', '조건을 겹친 전국 검색', $$select count(*) from public.search_stores('[["사장님"]]', p_cert => '{모범음식점}')$$, '0');
select t.sees('anon', '%는 글자로 찾음', $$select count(*) from public.search_stores('[["사%님"]]')$$, '0');
select t.blocked('anon', '빈 검색어로 모두 받기', $$select count(*) from public.search_stores('[]')$$, '검색어');
select t.blocked('anon', '빈 낱말로 모두 받기', $$select count(*) from public.search_stores('[[""]]')$$, '검색어');

-- 7-2. 점검 사이에 DB가 다시 켜진 것을 남긴다. 켜지기 전의 점검 기록이 있을 때 한 번만
insert into public.monitor_checks (at, target, ok, ms) values (pg_postmaster_start_time() - interval '1 minute', 'site', true, 1);
insert into public.monitor_checks (at, target, ok, ms) values (now(), 'site', true, 1);
insert into public.monitor_checks (at, target, ok, ms) values (now() + interval '1 second', 'site', true, 1);
select t.ok('DB가 다시 켜진 기록은 한 줄', (select count(*) = 1 and bool_and(ended_at is not null) from public.monitor_incidents where kind = 'restart'));

-- 7-3. 회원 관리: 관리자만 회원을 보고 멈춘다. 멈춘 회원의 글은 어느 길로도 들어가지 않는다
select t.blocked(who, '회원 목록', 'select public.admin_members()'),
       t.blocked(who, '회원 멈추기', format('select public.admin_block_member(%L, %L)', t.id('other'), '장난 글'))
  from (values ('member'), ('owner'), ('admin1')) w (who);
select t.sees('admin', '회원 찾기', $$select public.admin_members('other@') ->> 'total'$$, '1');
select t.sees('admin', '% 기호는 글자로 찾는다', $$select public.admin_members('%') ->> 'total'$$, '0');
select t.ok('회원 목록을 본 것이 접속기록에 남음', exists (select 1 from public.access_log where action = 'members' and t.id('other') = any (subjects)));
select t.blocked('admin', '관리자 멈추기', format('select public.admin_block_member(%L, %L)', t.id('admin'), '장난 글'), '관리자');
select t.blocked('admin', '사유 없이 멈추기', format('select public.admin_block_member(%L, %L)', t.id('other'), ' '), '사유');
select t.blocked('admin', '없는 기간', format('select public.admin_block_member(%L, %L, 3)', t.id('other'), '장난 글'), '기간');
select t.allowed('admin', '회원 멈추기', format('select public.admin_block_member(%L, %L, 7)', t.id('other'), '장난 글'));
select t.sees('admin', '멈춘 회원만 보기', $$select public.admin_members('', true) #>> '{rows,0,reason}'$$, '장난 글');
select t.blocked('other', '멈춘 회원의 메뉴 알려 주기', t.tip('[{"name": "국수", "price": 9000}]', 4), '제한된');
select t.blocked('other', '멈춘 회원의 식당 신고', $$select public.send_feedback('report', 'closed', '문을 닫았어요', 2)$$, '제한된');
select t.allowed('other', '멈춘 회원의 문의', $$select public.send_feedback('inquiry', 'use', '왜 막혔나요')$$);
select t.allowed('member', '다른 회원은 그대로', $$select public.send_feedback('report', 'closed', '문을 닫았어요', 2)$$);
select t.sees('admin', '식당 이름으로 신고 찾기', $$select public.admin_feedback(true, null, 'report', '사장님') #>> '{0,same_store}'$$, '1');
select t.sees('admin', '맞지 않는 말로는 나오지 않음', $$select jsonb_array_length(public.admin_feedback(true, null, null, '없는말'))$$, '0');
update public.member_blocks set until = now() - interval '1 minute' where user_id = t.id('other');
select t.allowed('other', '기간이 지나면 다시 씀', $$select public.send_feedback('report', 'closed', '문을 닫았어요', 2)$$);
select t.allowed('admin', '다시 멈추기', format('select public.admin_block_member(%L, %L)', t.id('owner'), '거짓 정보'));
select t.blocked('owner', '멈춘 사장님의 가게 소식', $$select public.add_store_news('70000000-0000-4000-8000-000000000004', 2, '소식')$$, '제한된');
select t.blocked('owner', '멈춘 사장님의 가게 행사', $$select public.add_store_event('71000000-0000-4000-8000-000000000002', 2, jsonb_build_object('kind', 'price', 'menu', '갈치조림', 'regular', 15000, 'price', 13000, 'until', (now() at time zone 'Asia/Seoul')::date + 7))$$, '제한된');
select t.blocked('owner', '멈춘 사장님이 식당 고치기', $$update public.restaurants set main_menu = '국수' where id = 2$$, '제한된');
select t.allowed('admin', '멈춤 풀기', format('select public.admin_unblock_member(%L)', t.id('owner')));
select t.allowed('owner', '풀린 뒤 가게 소식', $$select public.add_store_news('70000000-0000-4000-8000-000000000005', 2, '소식')$$);
select t.allowed('owner', '풀린 뒤 가게 행사', $$select public.add_store_event('71000000-0000-4000-8000-000000000003', 2, jsonb_build_object('kind', 'price', 'menu', '갈치조림', 'regular', 15000, 'price', 13000, 'until', (now() at time zone 'Asia/Seoul')::date + 7))$$);

-- 7-1. 가게 물건 거래: 열기 전에는 아무도 못 쓰고, 정보는 받아들인 뒤에 두 사람에게만 보인다
update public.restaurants set owner_id = t.id('other'), is_closed = false, is_verified = true where id = 1;
insert into public.owner_verifications (restaurant_id, owner_id, biz_reg_number, status) values (1, t.id('other'), '2222222222', 'approved')
on conflict (restaurant_id, owner_id) do update set biz_reg_number = excluded.biz_reg_number, status = excluded.status;
create function t.item(n integer, patch jsonb default '{}', store integer default 2) returns text language sql as $$
  select format('select public.save_market_post(%L, %s, %L)', '73000000-0000-4000-8000-00000000000' || n, store,
    '{"kind": "sell", "category": "table", "title": "나무 식탁", "price": 50000, "state": "흠집이 조금 있어요", "faults": "없어요", "checked": true, "photos": []}'::jsonb || patch) $$;
create function t.person(store integer, patch jsonb default '{}') returns text language sql as $$
  select format('select public.save_market_person(%s, %L)', store, '{"phone": "010-1234-5678", "name": "홍길동", "email": "a@example.test", "rules": true, "info": true}'::jsonb || patch) $$;
create function t.ask(n integer, post integer, store integer default 1, more text default 'null, null, true') returns text language sql as $$
  select format('select public.ask_market(%L, %s, %L, %s)', '74000000-0000-4000-8000-00000000000' || n, store, '73000000-0000-4000-8000-00000000000' || post, more) $$;

select t.blocked('owner', '열지 않은 게시판', 'select public.market_board(2)', '열지 않았어요');
select t.blocked('owner', '사장님이 게시판 열기', 'select public.admin_open_market(true)');
select t.allowed('admin', '게시판 열기', 'select public.admin_open_market(true)');
select t.blocked(who, '게시판 보기', 'select public.market_board(2)') from unnest(array['anon', 'member', 'other']) who;
select t.blocked('owner', '표 바로 읽기: ' || name, 'select * from public.' || name, 'permission denied') from unnest(array['market_people', 'market_posts', 'market_asks', 'market_reports', 'market_blocks', 'market_bans']) name;
select t.blocked('owner', '동의하기 전에 올리기', t.item(1), '동의');
select t.blocked('owner', '한쪽만 동의', t.person(2, '{"info": false}'), '각각 동의');
select t.allowed('owner', '전화번호만 적기', t.person(2, '{"name": "", "email": ""}'));
select t.blocked('owner', '신원 정보 없이 팔기', t.item(1), '대표자 이름');
select t.allowed('owner', '정보 적기', t.person(2));
select t.allowed('other', '정보 적기', t.person(1, '{"phone": "010-9999-8888", "name": "", "email": ""}'));
select t.blocked('owner', '올릴 수 없는 글: ' || patch, t.item(1, patch::jsonb), because) from (values
  ('{"checked": false}', '확인'), ('{"price": null}', '가격'), ('{"faults": " "}', '고장'), ('{"electric": true}', '인증'), ('{"category": "fire"}', '가스인지'),
  ('{"gas": "LPG", "mark": "12-3"}', '표시 사진'), ('{"title": "가게 권리금"}', '올릴 수 없는'), ('{"state": "010 1234 5678로 전화 주세요"}', '전화번호'),
  ('{"photos": ["d0000000-0000-4000-8000-000000000004/a.jpg"]}', '사진')) v (patch, because);
insert into storage.objects (bucket_id, name) values ('market_photos', t.id('owner') || '/73000000-0000-4000-8000-000000000001.jpg');
select t.allowed('owner', '표시와 사진이 있는 화구 올리기', t.item(1, jsonb_build_object('category', 'fire', 'gas', 'LPG', 'mark', '12-3', 'photos', jsonb_build_array(t.id('owner') || '/73000000-0000-4000-8000-000000000001.jpg'))));
select t.sees('other', '다른 사장님에게 보임', $$select public.market_board(1) #>> '{posts,0,title}'$$, '나무 식탁');
select t.sees('other', '글에 전화번호와 상호가 없음', $$select public.market_board(1)::text ~ '(1234-5678|사장님 식당|홍길동|1234567890)'$$, 'false');
select t.sees(who, '글 사진', $$select count(*) from storage.objects where bucket_id = 'market_photos'$$, n) from (values ('other', '1'), ('owner', '1'), ('member', '0')) v (who, n);
select t.blocked('member', '사진 올리기', format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'market_photos', t.id('member') || '/73000000-0000-4000-8000-000000000009.jpg'));
select t.blocked('other', '남의 폴더에 사진 올리기', format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'market_photos', t.id('owner') || '/73000000-0000-4000-8000-000000000009.jpg'));
select t.allowed('other', '내 폴더에 사진 올리기', format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'market_photos', t.id('other') || '/73000000-0000-4000-8000-000000000009.jpg'));
select t.blocked('other', '남의 글 고치기', t.item(1, '{}', 1), '고칠 수 없는|대표자');

select t.blocked('other', '동의 없이 연락', t.ask(1, 1, 1, 'null, null, false'), '확인해 주세요');
select t.blocked('owner', '내 글에 연락', t.ask(1, 1, 2), '연락할 수 없는');
select t.allowed('other', '연락 요청', t.ask(1, 1));
select t.blocked('other', '같은 글에 또 연락', t.ask(2, 1), '이미');
select t.sees('other', '받아들이기 전에는 정보가 없음', $$select public.market_board(1) #>> '{asks,0,info}'$$, null);
select t.blocked('other', '내 요청을 내가 받아들이기', $$select public.answer_market_ask('74000000-0000-4000-8000-000000000001', 1, true, true)$$, '이미 답한');
select t.blocked('owner', '동의 없이 받아들이기', $$select public.answer_market_ask('74000000-0000-4000-8000-000000000001', 2, true)$$, '동의');
select t.allowed('owner', '받아들이기', $$select public.answer_market_ask('74000000-0000-4000-8000-000000000001', 2, true, true)$$);
select t.sees('other', '사는 사람이 보는 판매자 정보', $$select public.market_board(1) #> '{asks,0,info}' ?& array['store', 'name', 'address', 'phone', 'email', 'biz_no']$$, 'true');
select t.sees('owner', '파는 사람이 보는 정보는 상호와 전화번호만', $$select string_agg(k, ',' order by k) from jsonb_object_keys(public.market_board(2) #> '{asks,0,info}') k$$, 'phone,store');

-- 구해요: 답하는 쪽이 판매자다
select t.allowed('other', '구해요 올리기', t.item(2, '{"kind": "want", "faults": "", "price": null}', 1));
select t.blocked('owner', '물건을 고르지 않고 연락', t.ask(3, 2, 2), '물건을 골라');
select t.allowed('owner', '내 물건을 골라 연락', t.ask(3, 2, 2, $$'73000000-0000-4000-8000-000000000001', null, true$$));
select t.allowed('other', '구해요에서 받아들이기', $$select public.answer_market_ask('74000000-0000-4000-8000-000000000003', 1, true, true)$$);
select t.sees('other', '구한 사람이 보는 판매자 정보', $$select string_agg(a #>> '{info,biz_no}', ',') from jsonb_array_elements(public.market_board(1) -> 'asks') a where a ->> 'post' like '%2'$$, '1234567890');

-- 신고, 가리기, 지우기, 이용 제한
select t.allowed('other', '신고', $$select public.report_market_post('75000000-0000-4000-8000-000000000001', 1, '73000000-0000-4000-8000-000000000001', 'banned', '각인이 없어요')$$);
select t.blocked('owner', '관리자 일: ' || c, c) from unnest(array['select public.admin_market()', $$select public.admin_act_market('73000000-0000-4000-8000-000000000001', 'remove', '이유')$$, $$select public.admin_ban_market('73000000-0000-4000-8000-000000000001', 7, '이유')$$]) c;
select t.sees('admin', '관리자가 보는 신고', $$select public.admin_market() #>> '{reports,0,reason}'$$, 'banned');
select t.allowed('admin', '글 가리기', $$select public.admin_act_market('73000000-0000-4000-8000-000000000001', 'hide', '각인을 확인해요')$$);
select t.sees('other', '가린 글은 목록에 없고 자리만 보임', $$select jsonb_array_length(b -> 'posts') || '/' || (b #>> '{gone,0,removed}') from public.market_board(1) b$$, '0/false');
select t.sees('other', '가린 글의 사진', $$select count(*) from storage.objects where name like 'c0%' and bucket_id = 'market_photos'$$, '0');
select t.sees('owner', '올린 사장님은 이유를 봄', $$select public.market_board(2) #>> '{mine,0,reason}'$$, '각인을 확인해요');
select t.blocked('owner', '가린 글 고치기', t.item(1), '고칠 수 없는');
select t.ok('두 사장님 모두에게 알림', count(distinct user_id) = 2) from public.notifications where body like '%각인을 확인해요%';
select t.ok('가린 동안 신고는 열려 있음', closed_at is null and result is not null) from public.market_reports;
update public.market_posts set hidden_until = now() - interval '1 second' where hidden_until is not null;
select t.sees('other', '30일이 지나면 다시 보임', $$select jsonb_array_length(public.market_board(1) -> 'posts')$$, '1');
select t.allowed('admin', '글 지우기', $$select public.admin_act_market('73000000-0000-4000-8000-000000000001', 'remove', '각인이 없어요')$$);
select t.ok('지우면 신고가 끝남', closed_at is not null) from public.market_reports;
select t.allowed('owner', '새 글', t.item(3));
select t.allowed('admin', '이용 제한', $$select public.admin_ban_market('73000000-0000-4000-8000-000000000003', 7, '되풀이했어요')$$);
select t.blocked('owner', '제한된 사장님의 글', t.item(4), '제한되어');
select t.sees('other', '제한된 사장님의 글은 보이지 않음', $$select jsonb_array_length(public.market_board(1) -> 'posts')$$, '0');
select t.allowed('admin', '제한 풀기', $$select public.admin_ban_market('73000000-0000-4000-8000-000000000003', 0, '')$$);

-- 차단, 거래 완료, 폐업
select t.allowed('other', '차단', $$select public.block_market_owner(1, '73000000-0000-4000-8000-000000000003')$$);
select t.sees(who, '차단하면 서로의 글이 안 보임', format($$select jsonb_array_length(public.market_board(%s) -> 'posts')$$, store), '0') from (values ('owner', 2), ('other', 1)) v (who, store);
select t.blocked('other', '차단한 사장님에게 연락', t.ask(5, 3), '연락할 수 없는');
delete from public.market_blocks;
select t.allowed('other', '남의 글 끝내기는 아무 일도 없음', $$select public.end_market_post('73000000-0000-4000-8000-000000000003', true)$$);
select t.ok('남이 끝내도 그대로', status = 'open') from public.market_posts where title = '나무 식탁' and id::text like '%3';
select t.allowed('owner', '거래 완료', $$select public.end_market_post('73000000-0000-4000-8000-000000000003', true)$$);
select t.allowed('owner', '정리할 글', t.item(6));
update public.restaurants set is_closed = true where id = 2;
select t.ok('폐업하면 글을 내림', status = 'deleted') from public.market_posts where id::text like '%6';
select t.blocked('owner', '폐업한 뒤 게시판', 'select public.market_board(2)', '승인된 가게');
update public.market_posts set ended_at = now() - interval '7 months' where ended_at is not null;
select public.clean_market();
select t.ok('6개월이 지난 글은 지우고 연락 기록은 남김', (select count(*) from public.market_posts where owner_id = t.id('owner')) = 0 and (select count(*) from public.market_asks) = 2);
update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'market_photos';
select t.ok('남은 사진 찾기', count(*) = 2) from public.market_photos_to_clear();

-- 7-2. 사장님 이야기: 별명으로만 보이고, 연락처는 막고, 가격을 맞추자는 글은 운영자가 먼저 본다
update public.restaurants set is_closed = false, province = '제주특별자치도' where id = 2;
update public.restaurants set province = '제주특별자치도' where id = 1;
create function t.intro(store integer, patch jsonb default '{}') returns text language sql as $$
  select format('select public.save_talk_person(%s, %L)', store, '{"name": "밤골목 솥", "food": "국밥·탕·면", "staff": "small", "rules": true, "info": true}'::jsonb || patch) $$;
create function t.talk(n integer, patch jsonb default '{}', store integer default 2) returns text language sql as $$
  select format('select public.save_talk_post(%L, %s, %L)', '76000000-0000-4000-8000-00000000000' || n, store,
    '{"topic": "save", "title": "남은 육수는 어떻게 보관하세요?", "body": "점심에 남으면 저녁까지 써요", "checked": true}'::jsonb || patch) $$;
create function t.reply(n integer, post integer, body text, store integer default 1) returns text language sql as $$
  select format('select public.save_talk_comment(%L, %s, %L, %L)', '77000000-0000-4000-8000-00000000000' || n, store, '76000000-0000-4000-8000-00000000000' || post, body) $$;
create function t.flag(n integer, target text, reason text, note text default null, store integer default 1) returns text language sql as $$
  select format('select public.report_talk(%L, %s, %L, %L, %L)', '78000000-0000-4000-8000-00000000000' || n, store, target, reason, note) $$;

select t.blocked('owner', '열지 않은 이야기', 'select public.talk_board(2)', '열지 않았어요');
select t.blocked('owner', '사장님이 이야기 열기', 'select public.admin_open_talk(true)');
select t.allowed('admin', '이야기 열기', 'select public.admin_open_talk(true)');
select t.ok('처음에는 모든 글을 먼저 확인', check_all) from public.talk_state;
select t.blocked('owner', '사장님이 먼저 확인 끄기', 'select public.admin_check_talk(false)');
select t.allowed('admin', '먼저 확인 끄기', 'select public.admin_check_talk(false)');
select t.blocked(who, '이야기 보기', 'select public.talk_board(2)') from unnest(array['anon', 'member', 'other']) who;
select t.blocked('owner', '표 바로 읽기: ' || name, 'select * from public.' || name, 'permission denied') from unnest(array['talk_people', 'talk_posts', 'talk_likes', 'talk_reports', 'talk_blocks', 'talk_bans']) name;
select t.blocked('owner', '소개를 적기 전에 글쓰기', t.talk(1), '소개를 먼저');
select t.blocked('owner', '적을 수 없는 소개: ' || patch, t.intro(2, patch::jsonb), because) from (values
  ('{"info": false}', '각각 동의'), ('{"name": "사장님식당 주방"}', '가게 이름'), ('{"name": "운영자"}', '운영자로'), ('{"name": "솥"}', '2자'), ('{"food": "아무거나"}', '업종'), ('{"price": "value"}', '운영 방식')) v (patch, because);
select t.allowed('owner', '소개 적기', t.intro(2, '{"price": "value", "menu": "few", "style": true}'));
select t.blocked('other', '같은 별명', t.intro(1), '이미 쓰고');
select t.allowed('other', '다른 별명', t.intro(1, '{"name": "돌담집"}'));
select t.blocked('owner', '올릴 수 없는 글: ' || patch, t.talk(1, patch::jsonb), because) from (values
  ('{"checked": false}', '확인'), ('{"title": ""}', '제목'), ('{"topic": "etc"}', '이야깃거리'), ('{"body": "010-1234-5678로 연락 주세요"}', '전화번호'), ('{"body": "064 123 4567"}', '전화번호'),
  ('{"body": "그 직원 900101-1234567"}', '주민등록번호'), ('{"body": "https://a.test 보세요"}', '바깥 주소'), ('{"body": "me@example.test 로 주세요"}', '이메일')) v (patch, because);
select t.sees('owner', '글 올리기', t.talk(1), 'open');
select t.sees('owner', '숫자가 많은 보통 글', t.talk(2, '{"body": "2026-12-28에 뼈 20kg를 100,000원에 샀고 하루 120그릇, 2027년에는 최저임금 10,700원이에요"}'), 'open');
select t.blocked('other', '남의 글 고치기', t.talk(1, '{}', 1), '고칠 수 없는');
select t.sees('other', '다른 사장님에게 보임', $$select public.talk_board(1) #>> '{posts,1,who,name}'$$, '밤골목 솥');
select t.sees('other', '가게 이름과 운영 방식은 보내지 않음', $$select (public.talk_board(1) -> 'posts')::text || (public.talk_post(1, '76000000-0000-4000-8000-000000000001'))::text ~ '(사장님 식당|"value"|"few"|제주)'$$, 'false');
select t.sees('other', '비슷한 가게와 우리 지역', $$select concat_ws('/', p ->> 'alike', p ->> 'same_food', p ->> 'near') from (select public.talk_board(1) #> '{posts,0}' p) x$$, 'true/true/true');

-- 확인 전인 글
select t.sees('owner', '가격을 맞추자는 글은 확인 전', t.talk(3, '{"body": "이 동네 국밥집은 다 같이 가격 올리면 어떨까요?"}'), 'held');
select t.sees('other', '확인 전인 글은 보이지 않음', $$select jsonb_array_length(b -> 'posts') || '/' || jsonb_array_length(b -> 'gone') from public.talk_board(1) b$$, '2/0');
select t.blocked('other', '확인 전인 글 열기', $$select public.talk_post(1, '76000000-0000-4000-8000-000000000003')$$, '볼 수 없는');
select t.sees('admin', '관리자가 보는 까닭', $$select concat_ws('/', p ->> 'hold', p ->> 'store') from (select public.admin_talk() #> '{posts,0}' p) x$$, 'price/사장님 식당');
select t.ok('관리자가 본 기록이 남음', count(*) = 1 and bool_and(subjects = array[t.id('owner')])) from public.access_log where action = 'talk';
select t.sees('owner', '고치면 바로 보임', t.talk(3, '{"body": "재료값이 올라 고민이에요"}'), 'open');
select t.ok('보통 말은 걸리지 않음: ' || body, public.talk_hold(body) is null) from unnest(array['배달비가 올라서 직원 모두 힘들어해요', '재료값에 맞는 메뉴를 고민해요', '할인 행사는 어떻게 하세요?', '거래처를 바꿨어요']) body;
select t.ok('확인할 말이 걸림: ' || body, public.talk_hold(body) = kind) from (values ('우리끼리 배달비 3천원으로 맞춰요', 'price'), ('가격 통일하자', 'price'), ('저 업체 불매합시다', 'boycott'), ('이 사람 뽑지 마세요', 'people'), ('진상 손님 명단', 'people')) v (body, kind);

-- 댓글과 도움돼요
select t.sees('other', '댓글', t.reply(1, 1, '얕은 통에 나눠 담아요'), 'open');
select t.blocked('other', '댓글에 전화번호', t.reply(2, 1, '01012345678'), '전화번호');
select t.ok('글쓴이에게 알림', count(*) = 1) from public.notifications where user_id = t.id('owner') and deeplink = '/owner?view=talk-post&post=76000000-0000-4000-8000-000000000001';
select t.blocked('owner', '내 글에 도움돼요', $$select public.like_talk(2, '76000000-0000-4000-8000-000000000001', true)$$, '누를 수 없는');
select t.allowed('other', '도움돼요', $$select public.like_talk(1, '76000000-0000-4000-8000-000000000001', true)$$);
select t.allowed('other', '도움돼요 두 번', $$select public.like_talk(1, '76000000-0000-4000-8000-000000000001', true)$$);
select t.sees('owner', '도움돼요와 댓글 수', $$select concat_ws('/', p ->> 'likes', jsonb_array_length(p -> 'comments')) from public.talk_post(2, '76000000-0000-4000-8000-000000000001') p$$, '1/1');

-- 신고: 개인정보는 바로 가리고, 운영자가 괜찮다고 본 글은 신고만으로 다시 가려지지 않는다
select t.blocked('other', '까닭 없이 신고', t.flag(1, '76000000-0000-4000-8000-000000000001', 'other'), '어떤 점');
select t.allowed('other', '개인정보 신고', t.flag(1, '76000000-0000-4000-8000-000000000001', 'privacy'));
select t.sees('other', '바로 가려지고 자리만 남음', $$select jsonb_array_length(b -> 'posts') || '/' || (b #>> '{gone,0,removed}') from public.talk_board(1) b$$, '2/false');
select t.sees('owner', '글쓴이는 이유를 보고 의견을 낼 수 있음', $$select string_agg(m ->> 'can_appeal', ',') from jsonb_array_elements(public.talk_board(2) -> 'mine') m where m ->> 'reason' like '%신고%'$$, 'true');
select t.blocked('other', '남의 글에 의견', $$select public.appeal_talk('76000000-0000-4000-8000-000000000001', '제 글이에요')$$, '낼 수 없는');
select t.allowed('owner', '의견 내기', $$select public.appeal_talk('76000000-0000-4000-8000-000000000001', '손님 이야기가 없어요')$$);
select t.blocked('owner', '의견은 한 번', $$select public.appeal_talk('76000000-0000-4000-8000-000000000001', '또 내요')$$, '낼 수 없는');
select t.blocked('admin', '이유 없이 처리', $$select public.admin_act_talk('76000000-0000-4000-8000-000000000001', 'show', '')$$, '이유');
select t.allowed('admin', '다시 보이기', $$select public.admin_act_talk('76000000-0000-4000-8000-000000000001', 'show', '개인정보가 없어요')$$);
select t.ok('두 사장님에게 알림', count(distinct user_id) = 2) from public.notifications where body like '%개인정보가 없어요%';
select t.ok('신고가 끝남', closed_at is not null) from public.talk_reports;
select t.allowed('other', '다시 신고', t.flag(2, '76000000-0000-4000-8000-000000000001', 'privacy'));
select t.sees('other', '확인한 글은 바로 가리지 않음', $$select jsonb_array_length(public.talk_board(1) -> 'posts')$$, '3');
select t.allowed('admin', '댓글 지우기', $$select public.admin_act_talk('77000000-0000-4000-8000-000000000001', 'remove', '확인 결과예요')$$);
select t.sees('owner', '지운 댓글은 자리만 보임', $$select public.talk_post(2, '76000000-0000-4000-8000-000000000001') #> '{comments,0}'$$, '{"id": "77000000-0000-4000-8000-000000000001", "gone": "removed"}');
select t.allowed('owner', '신고된 글을 글쓴이가 지우기', $$select public.delete_talk('76000000-0000-4000-8000-000000000001')$$);
select t.ok('지워도 신고한 때의 글이 남고 신고는 끝남', bool_and(closed_at is not null and post_id is null and copy like '남은 육수%')) from public.talk_reports;

-- 이용 제한, 차단, 읽을거리
select t.allowed('admin', '지운 글의 글쓴이도 제한', $$select public.admin_ban_talk('78000000-0000-4000-8000-000000000001', 7, '되풀이했어요')$$);
select t.blocked('owner', '제한된 사장님의 글', t.talk(4), '제한되어');
select t.allowed('owner', '제한돼도 볼 수 있음', 'select public.talk_board(2)');
select t.allowed('admin', '제한 풀기', $$select public.admin_ban_talk('78000000-0000-4000-8000-000000000001', 0, '')$$);
select t.allowed('admin', '읽을거리 올리기', $$select public.admin_save_talk('76000000-0000-4000-8000-000000000009', 'save', '재고 적는 법', '하루 한 번 적어요')$$);
select t.blocked('admin', '사장님 글을 운영자가 고치기', $$select public.admin_save_talk('76000000-0000-4000-8000-000000000002', 'save', '바꾼 제목', '바꾼 내용')$$, '운영자가 쓴');
-- 모든 글을 먼저 확인하는 동안: 보통 글도 기다리고, 보이게 하면 그때 알린다
select t.allowed('admin', '먼저 확인 켜기', 'select public.admin_check_talk(true)');
select t.sees('other', '보통 댓글도 확인 전', t.reply(5, 2, '저도 그렇게 해요'), 'held');
select t.sees('owner', '확인 전인 댓글은 글쓴이에게도 안 보임', $$select jsonb_array_length(public.talk_post(2, '76000000-0000-4000-8000-000000000002') -> 'comments')$$, '0');
select t.ok('확인 전에는 알리지 않음', count(*) = 0) from public.notifications where user_id = t.id('owner') and deeplink = '/owner?view=talk-post&post=76000000-0000-4000-8000-000000000002';
select t.allowed('admin', '댓글 보이기', $$select public.admin_act_talk('77000000-0000-4000-8000-000000000005', 'show', '운영자가 확인했어요.')$$);
select t.ok('보이게 하면 글쓴이에게 알림', count(*) = 1) from public.notifications where user_id = t.id('owner') and deeplink = '/owner?view=talk-post&post=76000000-0000-4000-8000-000000000002';
select t.sees('owner', '고친 글도 다시 확인', t.talk(2, '{"body": "뼈는 두 번 씻어요"}'), 'held');
select t.sees('other', '확인 전에는 안 보임', $$select count(*) from jsonb_array_elements(public.talk_board(1) -> 'posts') p where p ->> 'id' = '76000000-0000-4000-8000-000000000002'$$, '0');
select t.allowed('admin', '글 보이기', $$select public.admin_act_talk('76000000-0000-4000-8000-000000000002', 'show', '운영자가 확인했어요.')$$);
select t.allowed('other', '먼저 확인한 글도 개인정보 신고', t.flag(5, '76000000-0000-4000-8000-000000000002', 'privacy'));
select t.ok('올리기 전 확인만 거친 글은 먼저 가림', hidden_until > now()) from public.talk_posts where id = '76000000-0000-4000-8000-000000000002';
select t.allowed('admin', '신고를 확인하고 보이기', $$select public.admin_act_talk('76000000-0000-4000-8000-000000000002', 'show', '문제가 없어요')$$);
select t.allowed('admin', '먼저 확인 다시 끄기', 'select public.admin_check_talk(false)');
select t.allowed('other', '차단', $$select public.block_talk(1, '76000000-0000-4000-8000-000000000002')$$);
select t.sees(who, '차단하면 서로의 글이 안 보이고 읽을거리는 보임', format($$select count(*) from jsonb_array_elements(public.talk_board(%s) -> 'posts') p where not (p ->> 'mine')::boolean$$, store), '1') from (values ('owner', 2), ('other', 1)) v (who, store);
select t.blocked('other', '차단한 사장님의 글에 댓글', t.reply(3, 2, '안녕하세요'), '쓸 수 없는');
delete from public.talk_blocks;
select t.allowed('other', '남의 글 지우기는 아무 일도 없음', $$select public.delete_talk('76000000-0000-4000-8000-000000000002')$$);
select t.ok('남이 지워도 그대로', count(*) = 1) from public.talk_posts where id = '76000000-0000-4000-8000-000000000002';

-- 탈퇴와 그만두기. 서로 신고한 글이 있어도 막히지 않아야 한다
select t.allowed('other', '남길 댓글', t.reply(4, 2, '저도 궁금해요'));
select t.allowed('owner', '댓글 신고', t.flag(3, '77000000-0000-4000-8000-000000000004', 'ad', null, 2));
savepoint before_leave;
delete from auth.users where id = t.id('owner');
select t.ok('탈퇴하면 글과 소개가 없어짐', not exists (select 1 from public.talk_posts where owner_id is not null) and (select count(*) from public.talk_people) = 1);
rollback to before_leave;
update public.restaurants set owner_id = null where id = 2;
select t.ok('가게 연결을 끊으면 글과 소개가 없어짐', not exists (select 1 from public.talk_people where name = '밤골목 솥') and not exists (select 1 from public.talk_posts where id::text like '76%2'));
update public.restaurants set owner_id = t.id('owner') where id = 2;
select t.allowed('other', '그만두기', 'select public.leave_talk()');
select t.ok('그만두면 소개가 없어짐', count(*) = 0) from public.talk_people;
update public.talk_reports set closed_at = now() - interval '37 months';
select public.clean_talk();
select t.ok('3년이 지난 신고 기록을 지움', count(*) = 0) from public.talk_reports;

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

-- 밥 일기의 메뉴와 사진: 본인만 보고, 자기 기록에만 올린다
insert into public.store_visits (id, user_id, restaurant_id, visited_on) overriding system value values (900, t.id('member'), 1, current_date), (901, t.id('other'), 1, current_date);
create function t.photo(who text, visit text, last int) returns text language sql stable as $$ select t.id(who) || '/' || visit || '_people_00000000-0000-4000-8000-' || lpad(last::text, 12, '0') || '.jpg' $$;
create function t.add_photo(name text) returns text language sql stable as $$ select format('insert into storage.objects (bucket_id, name) values (''visit_photos'', %L)', name) $$;
insert into storage.objects (bucket_id, name) values ('visit_photos', t.photo('member', '900', 1));
select t.allowed('member', '일기에 메뉴 적기', $$select public.write_diary(900, 'again', '좋았다', '[{"name": "갈치조림", "price": 13000}, {"name": "공깃밥", "price": null}]')$$);
select t.allowed('member', '예전 앱의 일기 적기', $$select public.write_diary(900, null, '좋았다')$$);
select t.blocked('member', '이름 없는 메뉴', $$select public.write_diary(900, null, null, '[{"price": 13000}]')$$, '메뉴를');
select t.blocked('member', '이상한 가격', $$select public.write_diary(900, null, null, '[{"name": "갈치조림", "price": "싸다"}]')$$, '가격을');
select t.blocked('other', '남의 일기 적기', $$select public.write_diary(900, null, null, '[]')$$, '찾을 수 없');
select t.sees('member', '내 사진 일기', $$select jsonb_array_length(public.my_photo_diary() -> 0 -> 'photos')$$, '1'), t.sees('other', '남의 사진 일기', 'select public.my_photo_diary()', '[]');
select t.nothing(who, '남의 일기 사진', $$select id from storage.objects where bucket_id = 'visit_photos'$$), t.nothing(who, '남의 일기 사진 지우기', $$delete from storage.objects where bucket_id = 'visit_photos'$$)
  from (values ('anon'), ('other'), ('owner'), ('admin')) w (who);
select t.allowed('member', '내 기록에 사진 올리기', t.add_photo(t.photo('member', '900', 2))),
       t.blocked('member', '남의 기록에 사진 올리기', t.add_photo(t.photo('member', '901', 2)), 'row-level security'),
       t.blocked('other', '남의 폴더에 사진 올리기', t.add_photo(t.photo('member', '900', 2)), 'row-level security'),
       t.blocked('member', '이상한 이름의 사진', t.add_photo(t.photo('member', 'x', 2)), 'row-level security');
select t.blocked('member', '사진이 남은 기록 지우기', 'select public.remove_visit(900)', '사진을'), t.allowed('other', '사진이 없는 기록 지우기', 'select public.remove_visit(901)');
insert into storage.objects (bucket_id, name) select 'visit_photos', t.photo('member', '900', i) from generate_series(3, 5) i;
select t.blocked('member', '한 종류의 다섯 번째 사진', t.add_photo(t.photo('member', '900', 6)), 'row-level security'),
       t.allowed('member', '다른 종류의 사진', t.add_photo(replace(t.photo('member', '900', 6), 'people', 'food'))), t.blocked('member', '모르는 종류의 사진', t.add_photo(replace(t.photo('member', '900', 6), 'people', 'etc')), 'row-level security');

-- 사장님 소식과 팔로우: 스위치를 켜기 전에는 아무도 못 쓰고, 누가 팔로우했는지는 본인만 안다
update public.restaurants set owner_id = t.id('owner'), is_closed = false, is_verified = true where id = 2;
update public.owner_verifications set status = 'approved' where restaurant_id = 2 and owner_id = t.id('owner');
delete from public.store_news; delete from public.store_events;
create function t.post(n integer, patch jsonb default '{}') returns text language sql as $$
  select format('select public.add_store_post(%L, 2, %L)', '76000000-0000-4000-8000-00000000000' || n, '{"kind": "menu", "title": "오늘은 갈치조림", "body": "아침에 들어온 갈치로 끓여요"}'::jsonb || patch) $$;
create function t.news_photo(who text, n integer) returns text language sql stable as $$ select t.id(who) || '/76000000-0000-4000-8000-00000000000' || n || '.jpg' $$;
create function t.add_news_photo(name text) returns text language sql as $$ select format('insert into storage.objects (bucket_id, name) values (''news_photos'', %L)', name) $$;
select t.blocked(w.who, '열기 전: ' || c, c, '열지 않았어요') from (values ('anon', 'select public.store_feed(2)'), ('member', 'select public.my_follows()'), ('member', 'select public.follow_store(2, true)'),
  ('owner', 'select public.my_store_news(2)'), ('owner', t.post(1))) w (who, c);
select t.blocked('owner', '열기 전 사진 올리기', t.add_news_photo(t.news_photo('owner', 1)), 'row-level security');
select t.blocked('owner', '사장님이 스위치 켜기', $$select public.admin_set_switch('feed', true)$$), t.allowed('admin', '스위치 켜기', $$select public.admin_set_switch('feed', true)$$);
select t.blocked(w, '팔로우 표 바로 읽기', 'select * from public.store_follows', 'permission denied') from unnest(array['anon', 'member', 'owner', 'admin']) w;
select t.blocked('anon', '비회원 팔로우', 'select public.follow_store(2, true)', 'permission denied'), t.blocked('member', '사장님이 없는 가게 팔로우', 'select public.follow_store(3, true)', '함께하지 않는'),
       t.blocked('owner', '내 가게 팔로우', 'select public.follow_store(2, true)', '내 가게');
select t.allowed('member', '팔로우', 'select public.follow_store(2, true)'), t.allowed('member', '두 번 눌러도 하나', 'select public.follow_store(2, true)');
update public.store_follows set created_at = now() - interval '1 day', seen_at = now() - interval '1 day';
select t.sees('member', '내가 팔로우함', $$select public.store_feed(2) ->> 'following'$$, 'true'), t.sees('other', '남에게는 내 팔로우가 안 보임', $$select public.store_feed(2) ->> 'following'$$, 'false');
select t.blocked('owner', '올릴 수 없는 소식: ' || patch, t.post(1, patch::jsonb), because) from (values ('{"kind": "sale"}', '종류'), ('{"body": " "}', '2자에서'), ('{"body": "당뇨에 좋은 밥상"}', '병을'),
  ('{"body": "오늘 소주 한 병 무료"}', '술을'), ('{"title": "반값 맥주"}', '술을'), ('{"body": "010-1234-5678로 연락"}', '휴대폰'), ('{"photos": ["d0000000-0000-4000-8000-000000000004/a.jpg"], "mine": true}', '사진을')) v (patch, because);
select t.blocked('member', '손님이 소식 올리기', t.post(1), '승인된 가게'), t.blocked('member', '손님이 사진 올리기', t.add_news_photo(t.news_photo('member', 1)), 'row-level security'),
       t.blocked('owner', '남의 폴더에 사진 올리기', t.add_news_photo(t.news_photo('member', 1)), 'row-level security'), t.allowed('owner', '내 폴더에 사진 올리기', t.add_news_photo(t.news_photo('owner', 1)));
insert into storage.objects (bucket_id, name) values ('news_photos', t.news_photo('owner', 2)) on conflict do nothing;
insert into storage.objects (bucket_id, name) select 'news_photos', t.news_photo('owner', 1) where not exists (select 1 from storage.objects where name = t.news_photo('owner', 1));
select t.blocked('owner', '사진 확인 없이', t.post(1, jsonb_build_object('photos', jsonb_build_array(t.news_photo('owner', 1)))), '손님 얼굴');
select t.allowed('owner', '사진이 있는 소식', t.post(1, jsonb_build_object('mine', true, 'photos', jsonb_build_array(t.news_photo('owner', 1))))), t.allowed('owner', '기술과 예술 이야기는 됨', t.post(2, '{"body": "예술 같은 상차림, 기술 할인은 없어요"}'));
select t.sees('anon', '비회원도 소식을 봄', $$select jsonb_array_length(public.store_feed(2) -> 'posts')$$, '2'), t.sees('member', '새 소식 수', $$select public.my_follows() ->> 'fresh'$$, '2');
select t.sees('member', '소식에 가게 이름', $$select public.my_follows() #>> '{posts,0,name}'$$, '사장님 식당'), t.sees('other', '팔로우하지 않으면 비어 있음', $$select jsonb_array_length(public.my_follows() -> 'posts')$$, '0');
select t.sees(w.who, '소식 사진', $$select count(*) from storage.objects where bucket_id = 'news_photos'$$, n) from (values ('anon', '1'), ('member', '1'), ('owner', '2')) w (who, n);
select t.sees('anon', '목록 사진은 사진이 있는 소식에서', $$select public.store_covers() ->> '2'$$, 'c0000000-0000-4000-8000-000000000003/76000000-0000-4000-8000-000000000001.jpg');
select t.sees('owner', '사장님은 수만 봄', $$select (public.my_store_news(2) ->> 'followers') || (public.my_store_news(2)::text ~ 'b0000000')$$, '1false'), t.blocked('other', '남의 가게 소식 관리', 'select public.my_store_news(2)', '내 가게가 아니');
select t.allowed('member', '소식을 봄', 'select public.see_follows()');
update public.store_follows set seen_at = now() + interval '1 minute';
select t.sees('member', '본 뒤에는 새 소식 0', $$select public.my_follows() ->> 'fresh'$$, '0');
create function t.report(n integer, why text) returns text language sql as $$ select format('select public.report_store_news(%L, %L, %L)', '76000000-0000-4000-8000-00000000000' || n, why, '확인해 주세요') $$;
delete from public.feedback;
select t.blocked('member', '이유 없는 신고', t.report(1, 'x'), '이유'), t.sees('anon', '비회원 신고는 가리지 않음', t.report(1, 'photo'), 'false'), t.sees('member', '사실과 다르다는 신고도 가리지 않음', t.report(1, 'false'), 'false'),
       t.sees('member', '사람이 나온 사진 신고는 바로 가림', t.report(1, 'photo'), 'true'), t.blocked('member', '가린 소식 또 신고', t.report(1, 'photo'), '내려간');
select t.ok('신고가 관리자에게 감', count(*) = 3) from public.feedback where kind = 'report' and restaurant_id = 2 and body like '[사장님 소식]%';
select t.sees('member', '가린 소식의 사진', $$select count(*) from storage.objects where bucket_id = 'news_photos'$$, '0'), t.sees('owner', '사장님은 까닭을 봄', $$select public.my_store_news(2) #>> '{posts,0,why}'$$, 'report');
select t.allowed('admin', '확인하고 다시 보이기', $$select public.admin_hide_news('76000000-0000-4000-8000-000000000001', false)$$), t.sees('member', '확인한 소식은 신고만으로 가리지 않음', t.report(1, 'photo'), 'false');
select t.allowed('admin', '소식 숨기기', $$select public.admin_hide_news('76000000-0000-4000-8000-000000000001', true)$$), t.sees('anon', '숨긴 소식은 안 보임', $$select jsonb_array_length(public.store_feed(2) -> 'posts')$$, '1');
select t.sees('anon', '숨긴 소식의 사진은 목록에도 없음', $$select public.store_covers() ? '2'$$, 'false');
select t.ok('사장님께 알림 세 번', count(*) = 3) from public.notifications where user_id = t.id('owner') and deeplink = '/owner?view=tell';
select t.allowed('admin', '스위치 끄기', $$select public.admin_set_switch('feed', false)$$), t.sees('anon', '끄면 사진도 안 보임', $$select count(*) from storage.objects where bucket_id = 'news_photos'$$, '0'), t.allowed('member', '꺼도 팔로우는 끊을 수 있음', 'select public.follow_store(2, false)');
select t.ok('끊으면 기록이 없어짐', count(*) = 0) from public.store_follows;
insert into public.store_follows (user_id, restaurant_id) values (t.id('member'), 2);
update public.restaurants set owner_id = null where id = 2;
select t.ok('가게 연결이 끊기면 팔로우와 소식을 지움', (select count(*) from public.store_follows) + (select count(*) from public.store_news) = 0);
update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'news_photos';
select t.ok('남은 소식 사진 찾기', count(*) = 2) from public.news_photos_to_clear();
-- 친구와 채팅: 닫혀 있으면 아무도 못 쓰고, 열면 서로 받아들인 두 사람만 주고받는다
select t.blocked('member', '닫힌 친구 화면', 'select public.friend_board()', '아직 열지'), t.blocked('member', '닫힌 초대', 'select public.make_friend_invite()', '아직 열지'), t.blocked('anon', '비회원 친구 화면', 'select public.friend_board()');
select t.blocked('admin', '친구를 닫고 채팅만 열기', 'select public.admin_open_friends(false, true)', '먼저'), t.allowed('admin', '친구만 열기', 'select public.admin_open_friends(true, false)');
select t.nothing(who, '친구 표 직접 보기: ' || name, 'select 1 from public.' || name) from unnest(array['anon', 'member', 'admin']) who,
  unnest(array['friend_state', 'friend_people', 'friend_invites', 'friends', 'friend_messages', 'friend_blocks', 'friend_reports', 'friend_bans', 'friend_log']) name;
select t.blocked('member', '별명 없이 초대', 'select public.make_friend_invite()', '별명을'), t.blocked('member', '동의 없이 별명', $$select public.save_friend_name('밥친구', false)$$, '동의'),
       t.blocked('member', '운영자처럼 보이는 별명', $$select public.save_friend_name('바른 운영자', true)$$, '쓸 수 없는'), t.blocked('member', '전화번호 별명', $$select public.save_friend_name('01012345678', true)$$),
       t.allowed('member', '별명 정하기', $$select public.save_friend_name(' 밥친구 ', true)$$), t.allowed('other', '별명 정하기', $$select public.save_friend_name('국수파', true)$$), t.allowed('owner', '별명 정하기', $$select public.save_friend_name('사장', true)$$),
       t.allowed('member', '초대 만들기', 'select public.make_friend_invite()');
create function t.invite() returns uuid language sql stable as $$ select id from public.friend_invites where user_id = t.id('member') order by closed_at is null desc limit 1 $$;
create function t.room() returns uuid language sql stable as $$ select id from public.friends where t.id('member') in (a, b) and t.id('other') in (a, b) order by ended_at is null desc limit 1 $$;
select t.sees('other', '초대한 사람의 별명', format('select public.see_friend_invite(%L)', t.invite()), '{"me": "국수파", "name": "밥친구", "state": "open"}'), t.sees('member', '내가 보낸 초대', format('select public.see_friend_invite(%L)', t.invite()), '{"state": "mine"}');
select t.blocked('member', '내 초대를 내가 받기', format('select public.join_friend_invite(%L)', t.invite()), '쓸 수 없는'), t.allowed('other', '초대 받아들이기', format('select public.join_friend_invite(%L)', t.invite())),
       t.blocked('owner', '이미 다른 사람이 쓴 초대', format('select public.join_friend_invite(%L)', t.invite()), '쓸 수 없는'), t.sees('owner', '이미 쓴 초대에는 별명이 없음', format('select public.see_friend_invite(%L)', t.invite()), '{"state": "closed"}');
select t.ok('확인하기 전에는 친구가 아님', not exists (select 1 from public.friends)), t.blocked('other', '초대받은 사람이 대신 확인', format('select public.answer_friend_invite(%L, true)', t.invite()), '이미 답한');
select t.allowed('member', '친구로 받기', format('select public.answer_friend_invite(%L, true)', t.invite()));
create function t.send(friend uuid, id int, body text, store bigint default null) returns text language sql stable as $$
  select format('select public.send_friend_message(%L, %L, %L, %s)', '10000000-0000-4000-8000-' || lpad(id::text, 12, '0'), friend, body, coalesce(store::text, 'null')) $$;
select t.blocked('member', '채팅을 닫았을 때 글 보내기', t.send(t.room(), 1, '점심 먹자'), '채팅은 아직'), t.allowed('member', '채팅을 닫아도 식당 보내기', t.send(t.room(), 2, null, 1)), t.allowed('admin', '채팅 열기', 'select public.admin_open_friends(true, true)');
select t.blocked('member', '글과 식당을 함께', t.send(t.room(), 1, '점심', 1), '골라'), t.blocked('member', '빈 글', t.send(t.room(), 1, '  '), '골라'), t.blocked('member', '바깥 주소', t.send(t.room(), 1, '여기 봐 bit.ly/abc'), '바깥 주소'), t.blocked('member', '없는 식당', t.send(t.room(), 1, null, 999999), '보낼 수 없는'),
       t.allowed('member', '글 보내기', t.send(t.room(), 1, '점심 먹자. 12.5시?')), t.allowed('member', '같은 글 다시 보내기', t.send(t.room(), 1, '점심 먹자. 12.5시?')), t.allowed('other', '답하기', t.send(t.room(), 3, '좋아')),
       t.blocked('owner', '남의 방에 보내기', t.send(t.room(), 4, '끼어들기'), '찾을 수'), t.blocked('owner', '남의 방 보기', format('select public.friend_chat(%L)', t.room()), '찾을 수'), t.blocked('admin', '관리자가 대화 보기', format('select public.friend_chat(%L)', t.room()), '찾을 수');
select t.ok('두 번 눌러도 한 번만 감', count(*) = 2) from public.friend_messages where sender_id = t.id('member');
select t.ok('안 읽은 동안 알림은 한 번, 내용은 없음', count(*) = 1 and bool_and(title || body !~ '점심')) from public.notifications where user_id = t.id('other') and deeplink like '/friends/%';
select t.sees('other', '안 읽은 수', $$select public.friend_board() -> 'friends' -> 0 ->> 'unread'$$, '2'), t.sees('other', '대화 보기', format('select jsonb_array_length(public.friend_chat(%L) -> ''messages'')', t.room()), '3'), t.sees('other', '읽은 뒤', $$select public.friend_board() -> 'friends' -> 0 ->> 'unread'$$, '0');
select t.sees('other', '회원 번호가 답에 없음', format('select (public.friend_board()::text || public.friend_chat(%L)::text) ~ %L', t.room(), t.id('member') || '|' || t.id('other')), 'false');
select t.allowed('other', '여기 좋아요', $$select public.like_friend_store('10000000-0000-4000-8000-000000000002', true)$$), t.allowed('member', '내가 보낸 식당에 좋아요', $$select public.like_friend_store('10000000-0000-4000-8000-000000000002', false)$$), t.allowed('owner', '남의 방 식당에 좋아요', $$select public.like_friend_store('10000000-0000-4000-8000-000000000002', false)$$);
select t.ok('좋아요는 받은 친구만 바꿈', liked) from public.friend_messages where store_name is not null;
create function t.report(picked int[], note text) returns text language sql stable as $$
  select format('select public.report_friend(gen_random_uuid(), %L, ''abuse'', %L, %L)', t.room(), note, (select array_agg(('10000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid) from unnest(picked) i)) $$;
select t.blocked('other', '내 메시지만 골라 신고', t.report(array[3], ''), '고르거나'), t.blocked('owner', '남의 방 신고', t.report(array[1], ''), '찾을 수'), t.allowed('other', '신고', t.report(array[1, 3], '자꾸 보내요'));
select t.ok('고른 상대 메시지만 신고에 담김', jsonb_array_length(messages) = 1 and messages -> 0 ->> 'text' ~ '점심') from public.friend_reports;
select t.sees('admin', '신고 보기', $$select public.admin_friends() -> 'reports' -> 0 ->> 'name'$$, '밥친구');
select t.ok('신고를 본 기록이 남음', count(*) = 1) from public.access_log where action = 'friends';
select t.allowed('admin', '이용 제한', format('select public.admin_close_friend_report(%L, ''7'', ''욕설'')', id)) from public.friend_reports;
select t.blocked('member', '제한된 회원이 보내기', t.send(t.room(), 5, '안녕'), '제한'), t.sees('member', '제한된 까닭', $$select public.friend_board() -> 'ban' ->> 'reason'$$, '욕설'), t.allowed('admin', '제한 풀기', format('select public.admin_unban_friend(%L)', t.id('member'))), t.allowed('member', '다시 보내기', t.send(t.room(), 5, '안녕'));
select t.allowed('other', '차단', format('select public.block_friend(%L)', t.room()));
select t.blocked('member', '차단한 사람에게 보내기', t.send(t.room(), 6, '왜'), '지금은 보낼 수 없'), t.sees('other', '차단한 사람은 목록에 없음', $$select jsonb_array_length(public.friend_board() -> 'friends')$$, '0'), t.sees('member', '차단당한 것은 알리지 않음', $$select public.friend_board()::text ~ '차단'$$, 'false'),
       t.allowed('member', '새 초대', 'select public.make_friend_invite()');
select t.sees('other', '차단한 사람의 초대', format('select public.see_friend_invite(%L)', t.invite()), '{"state": "closed"}'), t.allowed('other', '남의 차단 풀기', format('select public.unblock_friend(%s)', (select id from public.friend_blocks))), t.sees('other', '차단을 푼 뒤의 초대', format('select public.see_friend_invite(%L) ->> ''state''', t.invite()), 'open');
update public.friend_invites set created_at = now() - interval '8 days';
select t.sees('other', '7일이 지난 초대', format('select public.see_friend_invite(%L)', t.invite()), '{"state": "closed"}');
insert into public.friend_invites (user_id) select t.id('member') from generate_series(1, 10);
select t.blocked('member', '하루 열한 번째 초대', 'select public.make_friend_invite()', '10번');
insert into public.friends (a, b) values (t.id('member'), t.id('owner'));
insert into public.friend_messages (id, friend_id, sender_id, body) select gen_random_uuid(), f.id, t.id('owner'), '글' || i from public.friends f, generate_series(1, 20) i where f.ended_at is null;
select t.blocked('owner', '1분에 스물한 번째 글', t.send(id, 7, '또'), '너무 빨리') from public.friends where ended_at is null;
update public.friends set a = null where ended_at is null;
select t.ok('탈퇴하면 친구가 끝나고 대화는 30일 남음', count(*) = 0) from public.friends where ended_at is null;
select t.sees('owner', '탈퇴한 친구의 이름', $$select public.friend_board() -> 'friends' -> 0 ->> 'name'$$, '탈퇴한 회원');
select t.ok('초대하고 보낸 때와 IP를 남김', count(distinct user_id) = 2 and bool_and(ip = '203.0.113.7')) from public.friend_log;
insert into public.friend_log (user_id, created_at) values (t.id('member'), now() - interval '89 days'), (gen_random_uuid(), now() - interval '4 months');
update public.friends set ended_at = now() - interval '31 days';
update public.friend_reports set closed_at = now() - interval '4 years';
select public.clean_friends();
select t.ok('접속 기록은 석 달을 채우고 지움', min(created_at) between now() - interval '90 days' and now() - interval '88 days') from public.friend_log;
select t.ok('보관 기간이 지난 것은 지움', (select count(*) from public.friends) + (select count(*) from public.friend_messages) + (select count(*) from public.friend_reports) + (select count(*) from public.friend_invites where created_at < now() - interval '30 days') = 0);

select t.sees('anon', '인증 명단 날짜를 볼 수 있음', $$select public.data_dates() ? 'certs'$$, 'true');
-- 목록의 다녀간 사람 수: 세 명부터 숫자만 보인다
insert into public.store_visits (user_id, restaurant_id, visited_on) values (t.id('member'), 2, current_date), (t.id('owner'), 2, current_date), (t.id('member'), 2, current_date - 1);
select t.sees('anon', '두 명만 다녀간 곳은 사람 수가 없음', $$select public.store_visitors() ? '2'$$, 'false');
insert into public.store_visits (user_id, restaurant_id, visited_on) values (t.id('other'), 2, current_date);
select t.sees('anon', '세 명이 다녀간 곳의 사람 수', $$select public.store_visitors() ->> '2'$$, '3');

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
