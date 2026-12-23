// 발주 기록으로 평소 수량, 발주 주기, 산 가격을 셈한다. 화면이 없는 순수 함수만 둔다.
// 발주: { id, day: '2026-12-16', items: [{ name, unit, qty, price }] }  price는 한 단위 가격, 모르면 null

const DAY = 86400_000
const RECENT = 5           // 평소 수량은 최근 5번의 평균
export const ENOUGH = 3    // 이만큼은 쌓여야 '평소'라고 말한다. 그 전에는 '지난번'

export const todayKst = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
const toTime = (day) => Date.parse(`${day}T00:00:00Z`)
export const daysBetween = (from, to) => Math.round((toTime(to) - toTime(from)) / DAY)
export const addDays = (day, n) => new Date(toTime(day) + n * DAY).toISOString().slice(0, 10)
export const dayText = (day, options = { month: 'long', day: 'numeric' }) =>
  new Date(toTime(day)).toLocaleDateString('ko-KR', { ...options, timeZone: 'UTC' })
export const won = (n) => `${Math.round(n).toLocaleString('ko-KR')}원`

const squash = (s) => String(s ?? '').replace(/\s+/g, '').toLowerCase()
/** 띄어쓰기와 대소문자가 달라도 같은 품목으로 본다. 단위가 다르면 다른 품목이다 */
export const itemKey = ({ name, unit }) => `${squash(name)}|${squash(unit)}`
/** '15kg 망'의 세는 말은 '망', '1kg'처럼 무게뿐이면 '개' */
export const counter = (unit) => unit.replace(/\d[\d.,]*\s*(kg|g|ml|l|킬로|그램|리터)?/gi, '').trim() || '개'
export const orderTotal = (items) => items.reduce((sum, i) => sum + (i.price ?? 0) * i.qty, 0)

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
/** 날짜 목록(최신 먼저)의 보통 간격. 세 번은 쌓여야 말한다 */
const usualGap = (days) => {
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
      // 하루에 나눠 산 것은 합쳐야 평균이 맞다. 가격은 싼 쪽을 남긴다
      if (same) {
        same.qty += item.qty
        same.price = same.price && item.price ? Math.min(same.price, item.price) : same.price ?? item.price ?? null
      } else history.push({ day: order.day, qty: item.qty, price: item.price ?? null })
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

const plain = (s) => squash(s).replace(/\(.*?\)/g, '')
/**
 * 품목 이름과 똑같은 시세만 찾는다. '깐양파'에 '양파' 시세를 붙이면 틀린 비교가 된다.
 * 시세: [{ item: '파', variety: '대파', day, price, before }]
 */
export function findMarket(name, prices) {
  const target = plain(name)
  const byVariety = prices.filter((p) => plain(p.variety) === target)
  if (byVariety.length) return byVariety[0]
  const byItem = prices.filter((p) => plain(p.item) === target)
  return byItem.length === 1 ? byItem[0] : null
}

/** 지난주와 견준 말. 3% 안쪽이면 비슷하다고 본다 */
export function trendOf({ price, before }) {
  if (!before) return null
  const change = (price - before) / before
  if (Math.abs(change) < 0.03) return { text: '지난주와 비슷', tone: '' }
  return change > 0 ? { text: '지난주보다 오름', tone: 'up' } : { text: '지난주보다 내림', tone: 'down' }
}
