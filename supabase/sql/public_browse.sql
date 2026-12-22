-- 로그인하지 않은 사람도 공개 식당을 볼 수 있게 한다. 화면을 배포하기 전에 한 번 실행한다.
--
-- 전에는 restaurants_select 규칙이 비회원(anon)에게 실행 권한이 없는 get_jwt_uid(), is_admin()을 불러
-- 비회원의 조회가 모두 오류로 끝났다. 비회원용 규칙을 따로 두어 이 함수들을 부르지 않게 한다.
begin;

-- 1. 회원: 규칙은 그대로, 대상만 로그인한 사람으로 좁힌다
alter policy restaurants_select on public.restaurants to authenticated;

-- 2. 비회원: 심사를 통과했고 영업 중인 식당만
create policy restaurants_select_public on public.restaurants
  for select to anon using (is_verified and not is_closed);

-- 3. 비회원은 화면에 쓰는 컬럼만 읽는다. owner_id 같은 내부 컬럼은 읽지 못하고, 쓰기 권한도 없다
revoke all on public.restaurants from anon;
grant select (
  id, store_name, biz_type, phone, road_name, lot_num, region, si, emd, lat, lng,
  main_menu, est_sodium_mg, is_measurable, certs, avoid_tags, naver_url,
  business_days, open_time, close_time, closed_days, is_verified, is_closed
) on public.restaurants to anon;

commit;

-- 되돌리기:
--   drop policy restaurants_select_public on public.restaurants;
--   alter policy restaurants_select on public.restaurants to public;
--   grant all on public.restaurants to anon;
