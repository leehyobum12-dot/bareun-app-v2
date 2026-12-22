// 광고 제거 이용권의 종류와 가격. 화면(src/domains/billing)과 서버가 이 파일 하나를 함께 쓴다.
// 가격을 바꾸면 화면 배포와 pass-pay 함수 배포를 같이 해야 한다. 이미 산 이용권에는 영향이 없다.
export const PLANS = {
  year: { name: '1년 이용권', days: 365, amount: 9900 },
  month: { name: '30일 이용권', days: 30, amount: 1900 },
}

/** 산 날부터 이 기간 안에는 이미 썼더라도 전액 돌려준다 (전자상거래법의 청약철회 기간과 같다) */
export const REFUND_DAYS = 7
