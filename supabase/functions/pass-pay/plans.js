// 광고 제거 이용권의 종류와 가격. 화면(src/domains/billing)과 서버가 이 파일 하나를 함께 쓴다.
// 가격을 바꾸면 화면 배포와 pass-pay 함수 배포를 같이 해야 한다. 이미 산 이용권에는 영향이 없다.
export const PLANS = {
  year: { name: '1년 이용권', days: 365, amount: 9900 },
  month: { name: '30일 이용권', days: 30, amount: 1900 },
}

/** 결제한 날부터 이 기간 안에는 이미 썼더라도 전액 돌려준다 (전자상거래법의 청약철회 기간과 같다) */
export const REFUND_DAYS = 7

const DAY = 86400000
const KST = 9 * 3600000

/**
 * 지금 환불하면 돌려줄 금액. 기간이 끝났거나 이미 환불했으면 0
 * - 7일 안: 전액. 법의 날짜 세는 방법대로 결제한 다음 날부터 세고, 마지막 날은 한국 시각 자정까지 인정한다
 * - 그 뒤: 쓴 날수만큼 뺀다. 다 채우지 않은 하루와 1원 미만은 이용자에게 유리하게 계산한다
 * - 아직 시작하지 않은(뒤에 이어 붙인) 이용권은 전액
 */
export function refundAmount({ status, amount, days, paid_at, starts_at, ends_at }, now = Date.now()) {
  if (status !== 'paid' || Date.parse(ends_at) <= now) return 0
  const paidDay = Math.floor((Date.parse(paid_at) + KST) / DAY)
  if (Math.floor((now + KST) / DAY) - paidDay <= REFUND_DAYS) return amount
  const used = Math.max(0, Math.floor((now - Date.parse(starts_at)) / DAY))
  return Math.max(0, amount - Math.floor((amount * used) / days))
}
