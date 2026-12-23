// 사장님이 알린 '평소와 다른 영업'을 손님에게 보여 주는 말. 사장님 화면의 미리보기와 손님 화면이 함께 쓴다
import { dayText } from './day.js'
import { tr } from '../../core/i18n/index.js'

export const OFF_LABEL = { closed: '오늘 쉬어요', sold_out: '재료 소진', hours: '영업시간 변경' }

/** notice: { status, from, to, note } */
export function noticeText({ status, from, to }, today) {
  if (status === 'sold_out') return tr('오늘 준비한 재료가 떨어졌어요')
  if (status === 'hours') return tr('오늘은 영업시간이 달라요')
  if (from <= today) return to === today ? tr('오늘 쉬어요') : tr('{to}까지 쉬어요', { to: dayText(to) })
  return from === to ? tr('{from}에 쉬어요', { from: dayText(from) }) : tr('{from}부터 {to}까지 쉬어요', { from: dayText(from), to: dayText(to) })
}
