// 사장님이 알린 행사를 손님에게 보여 주는 말. 사장님 화면의 미리보기와 손님 화면이 함께 쓴다
import { dayText } from './day.js'
import { locale, tr } from '../../core/i18n/index.js'

export const DAYS_LABEL = { all: '매일', weekday: '평일', weekend: '주말' }

export const wonText = (n) => tr('{price}원', { price: Number(n).toLocaleString(locale()) })

/** e: { kind, menu, regular, price, extra, days, from, to, until, note } */
export function eventTitle({ kind, menu, extra }) {
  if (kind === 'extra') return tr('{menu} 시키면 {extra} 더', { menu, extra })
  if (kind === 'new') return tr('새 메뉴 {menu}', { menu })
  return menu
}

export const eventWhen = ({ days, from, to }) => [tr(DAYS_LABEL[days] ?? DAYS_LABEL.all), from && to && `${from}~${to}`].filter(Boolean).join(' ')

/** 목록에 붙는 한 줄 */
export function eventLine(e) {
  const head = e.price != null ? `${eventTitle(e)} ${wonText(e.price)}` : eventTitle(e)
  return [head, (e.days !== 'all' || e.from) && eventWhen(e), tr('{day}까지', { day: dayText(e.until) })].filter(Boolean).join(' · ')
}
