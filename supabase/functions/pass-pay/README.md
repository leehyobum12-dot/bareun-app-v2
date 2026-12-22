# 광고 제거 이용권 결제 (pass-pay)

기간 이용권을 한 번 결제하는 방식이다. 자동결제는 없다. 가격은 `plans.js` 한 곳에 있다.

## 켜는 순서

1. 운영 DB에서 `supabase/sql/pass_orders.sql`을 한 번 실행한다.
2. 토스페이먼츠 시크릿 키(`test_gsk_…` 또는 `live_gsk_…`)를 Supabase Edge Function 비밀 값 `TOSS_SECRET_KEY`에 넣는다. 저장소에는 적지 않는다.
3. 함수를 배포한다: `supabase functions deploy pass-pay --use-api`
   (`verify_jwt = false`가 맞다. 결제사 알림에는 로그인 토큰이 없고, 앱의 요청은 함수가 로그인을 확인한다)
4. 토스페이먼츠 개발자센터의 웹훅에 `https://<프로젝트>.supabase.co/functions/v1/pass-pay`를 `PAYMENT_STATUS_CHANGED`로 등록한다.
5. 토스페이먼츠 결제 어드민에서 결제 수단은 카드와 간편결제만 켠다. 가상계좌는 환불할 때 계좌번호가 더 필요해 앱에서 환불되지 않는다.
6. `src/shared/legal/businessInfo.js`의 판매자 정보를 채운다. 비어 있으면 실제 키로는 결제가 열리지 않는다.
7. Vercel 환경 변수에 `VITE_PASS_ENABLED=true`, `VITE_TOSS_CLIENT_KEY`(`test_gck_…` 또는 `live_gck_…`)를 넣고 다시 배포한다.

**시험 키는 미리보기 배포에만 넣는다.** 시험 결제도 이용 기간을 주므로, 운영에 넣으면 누구나 공짜로 광고를 끌 수 있다.
비밀 값 `TOSS_SECRET_KEY`는 미리보기와 운영이 같이 쓰므로, 실제 키로 바꾸기 전에 시험 주문을 지운다.

## 멈추기

판매만 멈출 때는 `VITE_TOSS_CLIENT_KEY`를 비운다. 이미 산 사람은 계속 광고 없이 본다.
`VITE_PASS_ENABLED`를 끄면 산 사람에게도 광고가 보이므로, 판 뒤에는 끄지 않는다.

## 7일이 지난 환불

토스페이먼츠 상점관리자에서 남은 날수만큼 부분 취소한다. 알림을 받아 이용 기간이 자동으로 끝난다.

## 앱스토어에 낼 때

앱(Capacitor)에서는 구매 버튼이 나오지 않고, 웹에서 산 이용 기간만 확인한다.
애플 심사 지침 3.1.3(b)는 다른 곳에서 산 기능을 앱에서 쓰게 하려면 같은 상품을 앱 내 구입으로도 팔라고 한다.
그러므로 앱에 광고를 넣어 출시하기 전에 앱 내 구입을 더해야 한다.
