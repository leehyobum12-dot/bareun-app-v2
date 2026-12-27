// 발주 기록으로 평소 수량, 발주 주기, 산 가격을 셈한다. 화면이 없는 순수 함수만 둔다.
// 발주: { id, day: '2026-12-16', items: [{ name, unit, qty, price, place }] }  price는 한 단위 가격, place는 산 곳. 모르면 null

import { addDays, daysBetween } from '../../../shared/utils/day.js'

const RECENT = 5           // 평소 수량은 최근 5번의 평균
export const ENOUGH = 3    // 이만큼은 쌓여야 '평소'라고 말한다. 그 전에는 '지난번'

export const won = (n) => `${Math.round(n).toLocaleString('ko-KR')}원`

export const squash = (s) => String(s ?? '').replace(/\s+/g, '').toLowerCase()
/** 띄어쓰기와 대소문자가 달라도 같은 품목으로 본다. 단위가 다르면 다른 품목이다 */
export const itemKey = ({ name, unit }) => `${squash(name)}|${squash(unit)}`
/** '15kg 망'의 세는 말은 '망', '4개 묶음'은 '묶음', '1kg'처럼 양뿐이면 '개' */
export const counter = (unit) => unit.replace(/\d[\d.,]*\s*(kg|g|ml|l|킬로|그램|리터|[개구입알매]입?(?![가-힣]))?/gi, '').trim() || '개'
export const orderTotal = (items) => items.reduce((sum, i) => sum + (i.price ?? 0) * i.qty, 0)

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
/** 날짜 목록(최신 먼저)의 보통 간격. 세 번은 쌓여야 말한다 */
export const usualGap = (days) => {
  const recent = days.slice(0, RECENT + 1)
  if (recent.length < ENOUGH) return null
  return Math.max(1, Math.round(median(recent.slice(1).map((day, i) => daysBetween(day, recent[i])))))
}

/** 품목별 기록. 최근에 산 품목이 앞에 온다 */
export function summarizeItems(orders) {
  const map = new Map()
  for (const order of [...orders].sort((a, b) => b.day.localeCompare(a.day))) {
    for (const item of order.items) {
      const key = itemKey(item)
      if (!map.has(key)) map.set(key, { key, name: item.name, unit: item.unit, history: [] })
      const { history } = map.get(key)
      const same = history.find((h) => h.day === order.day)
      const bought = { price: item.price ?? null, place: item.place ?? null }
      // 하루에 나눠 산 것은 합쳐야 평균이 맞다. 가격과 산 곳은 싼 쪽을 남긴다
      if (same) {
        same.qty += item.qty
        if (bought.price && (!same.price || bought.price < same.price)) Object.assign(same, bought)
      } else history.push({ day: order.day, qty: item.qty, ...bought })
    }
  }
  return [...map.values()].map((item) => {
    const { history } = item
    const recent = history.slice(0, RECENT)
    const average = recent.reduce((sum, h) => sum + h.qty, 0) / recent.length
    // 늘 한 개 단위로 샀으면 평소 수량도 한 개 단위로, 아니면 반 개 단위로
    const step = recent.every((h) => Number.isInteger(h.qty)) ? 1 : 0.5
    const enough = history.length >= ENOUGH
    const priced = history.filter((h) => h.price)
    return {
      ...item,
      enough,
      usual: enough ? Math.max(step, Math.round(average / step) * step) : history[0].qty,
      gap: usualGap(history.map((h) => h.day)),
      last: priced[0] ?? null,
      lowest: priced.reduce((low, h) => (!low || h.price < low.price ? h : low), null),
    }
  })
}

/** 이번에 살 때가 된 품목. 품목마다 주기가 달라(채소는 매주, 식용유는 매달) 따로 본다 */
export function suggestItems(items, lastDay, today) {
  return items.filter(({ gap, history }) => {
    if (!gap) return history[0].day === lastDay
    const passed = daysBetween(history[0].day, today)
    return passed >= gap * 0.6 && passed <= gap * 4 // 오래 안 산 것은 이제 안 쓰는 품목으로 본다
  })
}

/** 가게 전체의 발주 주기 */
export function orderRhythm(orders, today) {
  const days = [...new Set(orders.map((o) => o.day))].sort().reverse()
  if (!days.length) return { last: null, gap: null, next: null, due: false }
  const gap = usualGap(days)
  const next = gap && addDays(days[0], gap)
  return { last: days[0], gap, next, due: Boolean(next && next <= today) }
}

/** 단위에 적힌 무게(kg). '15kg 망' → 15, '500g' → 0.5, 없으면 null */
export function weightOf(unit) {
  const found = unit.match(/(\d+(?:\.\d+)?)\s*(kg|킬로|g|그램)/i)
  if (!found) return null
  const kg = Number(found[1]) / (/^(kg|킬로)$/i.test(found[2]) ? 1 : 1000)
  return kg > 0 ? kg : null
}

// '표고'와 '표고버섯'은 같은 품목이다
const plain = (s) => squash(s).replace(/\(.*?\)/g, '').replace(/(.)버섯$/, '$1')
const newest = (list) => list.reduce((a, b) => (!a || b.day > a.day ? b : a), null)
/**
 * 품목 이름과 똑같은 시세만 찾는다. '깐양파'에 '양파' 시세를 붙이면 틀린 비교가 된다.
 * 품목 이름으로 찾으면 그 품목을 대표하는 품종 하나가 나온다 (market-prices/logic.js). 철이 바뀌어 대표가 둘이면 새것을 쓴다.
 * 시세: [{ item: '양파', variety: '저장양파', day, price, before }]
 */
export function findMarket(name, prices) {
  const target = plain(name)
  return newest(prices.filter((p) => plain(p.variety) === target)) ?? newest(prices.filter((p) => plain(p.item) === target))
}

/** 시세가 있는 내 품목. 같은 시세는 한 번만 */
export const marketOf = (items, prices) =>
  [...new Map(items.map((item) => ({ ...item, market: findMarket(item.name, prices) })).filter((i) => i.market)
    .map((i) => [i.market.item + i.market.variety, i])).values()]

/** 지난주와 견준 말. 3% 안쪽이면 비슷하다고 본다 */
export function trendOf({ price, before }) {
  if (!before) return null
  const change = (price - before) / before
  if (Math.abs(change) < 0.03) return { text: '지난주와 비슷', tone: '' }
  return change > 0 ? { text: '지난주보다 오름', tone: 'up' } : { text: '지난주보다 내림', tone: 'down' }
}

const FULL = 120 // 서버는 최근 기록을 이만큼만 준다 (my_supply_orders)
/** 달마다 쓴 발주 금액, 오래된 달부터. 기록을 시작한 달부터 최근 여섯 달까지 */
export function monthlyTotals(orders, today) {
  const of = (month) => orders.filter((o) => o.day.startsWith(month))
  const first = orders.reduce((min, o) => (o.day < min ? o.day : min), today).slice(0, 7)
  const months = []
  for (let day = today; months.length < 6 && day.slice(0, 7) >= first; day = addDays(`${day.slice(0, 7)}-01`, -1)) months.unshift(day.slice(0, 7))
  // 다 받지 못했다면 가장 오래된 달은 일부만 있어 적게 쓴 것처럼 보인다
  if (orders.length >= FULL && months.length > 1 && months[0] === first) months.shift()
  return months.map((month) => ({ month, times: of(month).length, total: of(month).reduce((sum, o) => sum + orderTotal(o.items), 0) }))
}
/**
 * 지난달 1일부터 오늘과 같은 날까지 쓴 금액. 달 중간에 지난달 전체와 견주면 늘 적어 보인다.
 * 지난달 중간에 기록을 시작했다면 견줄 수 없어 null
 */
export function lastMonthSoFar(orders, today) {
  const month = addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)
  if (!orders.some((o) => o.day < month)) return null
  return orders.filter((o) => o.day.startsWith(month) && o.day.slice(8) <= today.slice(8)).reduce((sum, o) => sum + orderTotal(o.items), 0)
}
