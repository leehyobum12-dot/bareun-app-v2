// 사장님이 알린 '평소와 다른 영업'을 손님에게 보여 주는 말. 사장님 화면의 미리보기와 손님 화면이 함께 쓴다
import { dayText } from './day.js'

export const OFF_LABEL = { closed: '오늘 쉬어요', sold_out: '재료 소진', hours: '영업시간 변경' }

/** notice: { status, from, to, note } */
export function noticeText({ status, from, to }, today) {
  if (status === 'sold_out') return '오늘 준비한 재료가 떨어졌어요'
  if (status === 'hours') return '오늘은 영업시간이 달라요'
  if (from <= today) return to === today ? '오늘 쉬어요' : `${dayText(to)}까지 쉬어요`
  return from === to ? `${dayText(from)}에 쉬어요` : `${dayText(from)}부터 ${dayText(to)}까지 쉬어요`
}
