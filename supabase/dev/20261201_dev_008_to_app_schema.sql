-- ============================================================
-- [DEV 전용] 008 스키마 → 앱 스키마 변환  (bareun-app-dev = nafoxcenmrednlgjxryd)
--
-- ⚠️ prod 에 적용하지 말 것. 그래서 supabase/migrations/ 가 아닌 supabase/dev/ 에 둔다.
-- 적용 순서 (dev):  이 파일 → supabase/migrations/20261201000000_009_align_app_schema.sql
--
-- 전제 (2026-12-01 확인):
--   - dev restaurants 0행 (008 Clean Slate 로 비워짐) → 컬럼 변환에 데이터 손실 없음
--   - 보존: profiles 3, raw_certifications 41,287 (전국 Bronze), storage 객체 2
-- 설계: docs/superpowers/specs/2026-12-01-schema-alignment-design.md
-- ============================================================

-- 안전장치: 가게 데이터가 있으면 중단 (이 변환은 빈 테이블 전제)
do $$
begin
  if (select count(*) from public.restaurants) > 0 then
    raise exception 'dev restaurants 에 데이터가 있습니다. 변환을 중단합니다.';
  end if;
end $$;

-- 1. 008 전용 뷰 제거 (구 컬럼명 참조, 앱에서 미사용)
drop view if exists public.restaurants_public;
drop view if exists public.change_detection_stats;

-- 2. 008 RPC 중 시그니처가 다른 것 제거 (009 가 앱 시그니처로 재생성)
drop function if exists public.get_nearby_restaurants(double precision, double precision, integer, text, text, text, text, text[], text, smallint);

-- 3. region: 자동 계산(GENERATED) → 일반 컬럼 (009 의 tr_restaurants_region 트리거가 관리)
alter table public.restaurants drop column if exists region;
alter table public.restaurants add column region text;

-- 4. 컬럼 이름: 008 → 앱
alter table public.restaurants rename column province       to si;
alter table public.restaurants rename column municipality   to sigungu;
alter table public.restaurants rename column address_road   to road_name;
alter table public.restaurants rename column address_lotnum to lot_num;
alter index if exists public.idx_restaurants_address_road rename to idx_restaurants_road_name;

-- 5. certs: text[] → 쉼표 문자열 (앱 parseCerts / DB normalize_certs 규칙)
drop index if exists public.idx_restaurants_certs;
alter table public.restaurants alter column certs drop default;
alter table public.restaurants alter column certs type text using nullif(array_to_string(certs, ','), '');
