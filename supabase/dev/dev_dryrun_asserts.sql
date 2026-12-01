-- dev 변환 + 009 검증 단언 (트랜잭션 안에서 실행 후 ROLLBACK)
--   begin; <20261201_dev_008_to_app_schema.sql>; <009>; <this>; rollback;
do $$
declare v_n bigint; v_m bigint; v_row record;
begin
  -- E1. 컬럼 체계가 prod(앱)와 같음
  select count(*) into v_n from information_schema.columns
   where table_schema='public' and table_name='restaurants'
     and column_name in ('si','sigungu','emd','region','road_name','lot_num','certs');
  if v_n <> 7 then raise exception 'E1 app columns missing: %', v_n; end if;
  select count(*) into v_n from information_schema.columns
   where table_schema='public' and table_name='restaurants'
     and column_name in ('province','municipality','address_road','address_lotnum');
  if v_n <> 0 then raise exception 'E1 old 008 columns remain: %', v_n; end if;

  -- E2. certs 는 text, region 은 일반 컬럼
  select udt_name into v_row from information_schema.columns where table_name='restaurants' and column_name='certs';
  if v_row.udt_name <> 'text' then raise exception 'E2 certs type %', v_row.udt_name; end if;
  select is_generated into v_row from information_schema.columns where table_name='restaurants' and column_name='region';
  if v_row.is_generated <> 'NEVER' then raise exception 'E2 region still generated'; end if;

  -- E3. 보존 데이터
  select count(*) into v_n from public.raw_certifications;
  if v_n <> 41287 then raise exception 'E3 raw_certifications changed: %', v_n; end if;
  select count(*) into v_n from public.profiles;
  if v_n <> 3 then raise exception 'E3 profiles changed: %', v_n; end if;

  -- E4. 파이프라인 업서트: 전국(신규 시도 포함) 적재 + 멱등
  perform public.bulk_upsert_restaurants(jsonb_build_array(
    jsonb_build_object('dedup_key','d1','store_name','서울테스트식당','si','서울특별시','sigungu','강남구','emd','역삼동',
                       'road_name','서울특별시 강남구 테헤란로 1','lat',37.4999,'lng',127.0365,'certs','안심식당',
                       'avoid_tags', jsonb_build_array('고나트륨'), 'cuisine_tags', jsonb_build_array('한식')),
    jsonb_build_object('dedup_key','d2','store_name','광주테스트식당','si','전남광주통합특별시','sigungu','북구','emd','용봉동',
                       'road_name','전남광주통합특별시 북구 용봉로 1','lat',35.1760,'lng',126.9100,'certs','모범음식점')));
  perform public.bulk_upsert_restaurants(jsonb_build_array(
    jsonb_build_object('dedup_key','d1','store_name','서울테스트식당','si','서울','sigungu','강남구','emd','역삼동',
                       'road_name','서울특별시 강남구 테헤란로 1')));
  select count(*) into v_n from public.restaurants;
  if v_n <> 2 then raise exception 'E4 row count after 2 runs: %', v_n; end if;

  -- E5. 트리거·정규화: region 자동, geog 자동, 시도 약칭 정규화, 빈 avoid 덮어쓰기 없음
  select region, si, geog is not null as has_geog, avoid_tags into v_row from public.restaurants where dedup_key='d1';
  if v_row.region <> '강남구 역삼동' then raise exception 'E5 region %', v_row.region; end if;
  if v_row.si <> '서울특별시' then raise exception 'E5 si %', v_row.si; end if;
  if not v_row.has_geog then raise exception 'E5 geog not set'; end if;
  if v_row.avoid_tags is distinct from '{고나트륨}'::text[] then raise exception 'E5 avoid_tags %', v_row.avoid_tags; end if;

  -- E6. 앱 RPC
  select count(*), coalesce(sum(cnt),0) into v_n, v_m from public.list_region_options();
  if v_m <> 2 then raise exception 'E6 region options sum %', v_m; end if;
  select count(*) into v_n from public.get_nearby_restaurants(37.4999, 127.0365, 1000);
  if v_n <> 1 then raise exception 'E6 nearby %', v_n; end if;
  select count(*) into v_n from public.get_nearby_restaurants(37.4999, 127.0365, 1000, p_avoid => array['고나트륨']);
  if v_n <> 0 then raise exception 'E6 avoid filter not applied'; end if;
end $$;
