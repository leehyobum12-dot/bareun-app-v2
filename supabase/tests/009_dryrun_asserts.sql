-- 009_dryrun_asserts.sql
-- 마이그레이션 009 검증 단언. 반드시 트랜잭션 안에서 실행하고 ROLLBACK 할 것:
--   begin; <009 migration>; <this file>; rollback;
-- 하나라도 실패하면 RAISE EXCEPTION 으로 전체가 중단된다.

do $$
declare
  v_owner uuid;
  v_n bigint;
  v_m bigint;
  v_row record;
begin
  -- ── 1. 비파괴: 행 수 유지 ──
  select count(*) into v_n from public.restaurants;
  if v_n <> 657 then raise exception 'A1 row count % <> 657', v_n; end if;

  -- ── 2. 백필 ──
  select count(*) into v_n from public.restaurants where sigungu is null;
  if v_n <> 0 then raise exception 'A2 sigungu null rows: %', v_n; end if;
  select count(*) into v_n from public.restaurants where si is null or si = '';
  if v_n <> 0 then raise exception 'A3 si empty rows: %', v_n; end if;
  select count(*) into v_n from public.restaurants where certs like '{%';
  if v_n <> 0 then raise exception 'A4 array-literal certs: %', v_n; end if;
  select count(*) into v_n from public.restaurants where certs like '%나트륨줄이기%';
  if v_n <> 0 then raise exception 'A5 legacy cert alias: %', v_n; end if;

  -- ── 3. RPC ──
  select count(*) into v_n from public.get_nearby_restaurants(33.25, 126.56, 5000);
  if v_n = 0 then raise exception 'A6 nearby returned 0'; end if;
  select count(*) into v_m from public.get_nearby_restaurants(33.25, 126.56, 5000, p_sigungu => '서귀포시');
  if v_m > v_n then raise exception 'A7 sigungu filter widened result % > %', v_m, v_n; end if;
  select count(*), coalesce(sum(cnt),0) into v_n, v_m from public.list_region_options();
  if v_n = 0 or v_m <> 657 then raise exception 'A8 region options rows=% sum=%', v_n, v_m; end if;

  -- ── 4. 보안: 사장님이 is_verified 를 직접 바꿀 수 없음 ──
  select owner_id into v_owner from public.restaurants where id = 1;
  update public.profiles set user_type = 'member' where id = v_owner;   -- 관리자 우회 제거 (롤백됨)
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner)::text, true);
  set local role authenticated;
  update public.restaurants set is_verified = false, quality_score = 99 where id = 1;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  select is_verified, quality_score into v_row from public.restaurants where id = 1;
  if v_row.is_verified is distinct from true then raise exception 'A9 owner changed is_verified'; end if;
  if v_row.quality_score = 99 then raise exception 'A10 owner changed quality_score'; end if;

  -- ── 5. 업서트: 기존 행 매칭 + 사장님 필드 보존 + 멱등 ──
  perform public.bulk_upsert_restaurants(jsonb_build_array(
    jsonb_build_object('dedup_key','t1','store_name','곽지곤지암해장국','si','제주특별자치도','sigungu','제주시',
                       'emd','애월읍','road_name','제주특별자치도 제주시 애월읍 곽지1길 4','certs','안심식당',
                       'cuisine_tags', jsonb_build_array('한식')),
    jsonb_build_object('dedup_key','t2','store_name','가리본가광양점','si','제주특별자치도','sigungu','제주시',
                       'emd','삼도일동','road_name','제주특별자치도 제주시 서사로19길 42',
                       'phone','064-000-0000','main_menu','X','certs','모범음식점')
  ));
  select count(*) into v_n from public.restaurants;
  if v_n <> 657 then raise exception 'B1 upsert created rows: %', v_n; end if;
  select dedup_key into v_row from public.restaurants where id = 2;
  if v_row.dedup_key is distinct from 't1' then raise exception 'B2 key not adopted on id=2'; end if;
  select phone, main_menu, certs into v_row from public.restaurants where id = 1;
  if v_row.phone = '064-000-0000' or v_row.main_menu = 'X' then raise exception 'B3 owner fields overwritten'; end if;
  if v_row.certs not like '%모범음식점%' then raise exception 'B4 certs not merged: %', v_row.certs; end if;
  select cuisine_tags into v_row from public.restaurants where id = 2;
  if not ('한식' = any(v_row.cuisine_tags)) then raise exception 'B5 tags not written'; end if;

  perform public.bulk_upsert_restaurants(jsonb_build_array(
    jsonb_build_object('dedup_key','t1','store_name','곽지곤지암해장국','si','제주특별자치도','sigungu','제주시',
                       'emd','애월읍','road_name','제주특별자치도 제주시 애월읍 곽지1길 4','certs','안심식당')
  ));
  select count(*) into v_n from public.restaurants;
  if v_n <> 657 then raise exception 'B6 second run created rows: %', v_n; end if;

  -- ── 6. region 트리거 ──
  update public.restaurants set emd = '테스트동' where id = 2;
  select region into v_row from public.restaurants where id = 2;
  if v_row.region <> '제주시 테스트동' then raise exception 'C1 region trigger: %', v_row.region; end if;

  raise notice '009 dry-run asserts (part 1): ALL PASSED';
end $$;

-- ── 최종 리뷰 반영 단언 ──
do $$
declare v_n bigint; v_row record;
begin
  -- D1. 빈 태그 배열 payload 가 기존 avoid_tags 를 지우지 않음 (건강 필터 보호)
  update public.restaurants set avoid_tags = '{고나트륨}' where id = 3;
  perform public.bulk_upsert_restaurants(jsonb_build_array(
    jsonb_build_object('dedup_key','t3','store_name','금산서당골','road_name','제주특별자치도 제주시 아봉로 73-1',
                       'avoid_tags', jsonb_build_array(), 'cuisine_tags', jsonb_build_array(),
                       'photos', '[]'::jsonb, 'business_hours', '{}'::jsonb)));
  select avoid_tags into v_row from public.restaurants where id = 3;
  if v_row.avoid_tags is distinct from '{고나트륨}'::text[] then raise exception 'D1 avoid_tags wiped: %', v_row.avoid_tags; end if;

  -- D2. 도로명 표기 차이(괄호 참고항목·이중 공백)가 있어도 기존 행에 매칭 → 중복 생성 없음
  perform public.bulk_upsert_restaurants(jsonb_build_array(
    jsonb_build_object('dedup_key','t4','store_name','대복해장국',
                       'road_name','제주특별자치도  제주시 구좌읍 김녕로 132 (김녕리)')));
  select count(*) into v_n from public.restaurants;
  if v_n <> 657 then raise exception 'D2 road variant created duplicate: %', v_n; end if;
  select dedup_key into v_row from public.restaurants where id = 4;
  if v_row.dedup_key is distinct from 't4' then raise exception 'D2 key not adopted on id=4'; end if;

  -- D3. 폐업 신호: 사장님 없는 행은 is_closed=true, 사장님 행은 건드리지 않음
  perform public.bulk_upsert_restaurants(jsonb_build_array(
    jsonb_build_object('dedup_key','t5','store_name','동이트는집','road_name','제주특별자치도 제주시 신산로 71',
                       'operational_status','permanently_closed'),
    jsonb_build_object('dedup_key','t2','store_name','가리본가광양점','road_name','제주특별자치도 제주시 서사로19길 42',
                       'operational_status','permanently_closed')));
  select is_closed into v_row from public.restaurants where id = 5;
  if v_row.is_closed is distinct from true then raise exception 'D3 closure not applied to public row'; end if;
  select is_closed into v_row from public.restaurants where id = 1;
  if v_row.is_closed is distinct from false then raise exception 'D3 owner row closed by pipeline'; end if;

  raise notice '009 dry-run asserts (part 2): ALL PASSED';
end $$;
