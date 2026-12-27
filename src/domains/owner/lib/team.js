// 직원 근무 시간과 급여, 재고, 가계부를 셈한다. 화면이 없는 순수 함수만 둔다
import { addDays, daysBetween } from '../../../shared/utils/day.js'
import { itemKey, orderTotal } from './supply.js'

/** 시간당 최저임금(원). 새해 값이 정해지면 더한다 */
const MIN_WAGE = { 2026: 10320, 2027: 10700 }
export const minWage = (year) => MIN_WAGE[year] ?? MIN_WAGE[Math.max(...Object.keys(MIN_WAGE).map(Number))]

const toMin = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m }
/** 일한 분. 끝이 시작보다 이르면 다음 날까지다 */
export const workedMinutes = ({ start, end, rest = 0 }) => Math.max(0, ((toMin(end) - toMin(start) + 1440) % 1440) - rest)
export const hoursText = (min) => (min % 60 ? `${Math.floor(min / 60)}시간 ${min % 60}분` : `${min / 60}시간`)
export const shiftMonth = (month, by) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
}

const sum = (list, of) => list.reduce((total, x) => total + of(x), 0)

/** 한 사람의 한 달. estimate는 적은 시간으로 셈한 급여이며 주휴·가산 수당과 세금은 들어 있지 않다 */
export function staffMonth(person, shifts, pays, month) {
  const mine = shifts.filter((s) => s.staff === person.id && s.day.startsWith(month))
  const minutes = sum(mine, workedMinutes)
  const gone = person.leftOn && person.leftOn.slice(0, 7) < month
  const estimate = person.payType === 'month' ? (gone ? 0 : person.pay) : Math.round((minutes / 60) * person.pay)
  const paid = sum(pays.filter((p) => p.staff === person.id && p.month === month), (p) => p.amount)
  return { shifts: mine, minutes, days: new Set(mine.map((s) => s.day)).size, estimate, paid }
}

/** 월요일부터 일요일까지 15시간 넘게 일한 주가 있는지. 주휴수당이 붙을 수 있다 */
export function longWeek(shifts) {
  const weeks = new Map()
  for (const s of shifts) {
    const dow = (new Date(`${s.day}T00:00:00Z`).getUTCDay() + 6) % 7
    const week = addDays(s.day, -dow)
    weeks.set(week, (weeks.get(week) ?? 0) + workedMinutes(s))
  }
  return [...weeks.values()].some((min) => min >= 15 * 60)
}

/** 30일 안에 건강진단을 다시 받아야 하는 사람 */
export const healthSoon = (staff, today) => staff.filter((p) => !p.leftOn && p.healthDue && daysBetween(today, p.healthDue) <= 30)

export const STOCK_TEXT = { out: '다 떨어졌어요', low: '얼마 안 남았어요', ok: '넉넉해요', none: '아직 안 셌어요' }
const STATUS_ORDER = { out: 0, low: 1, ok: 2, none: 3 }
/**
 * 센 것과 그 뒤에 산 것을 더해 지금 있는 양을 짐작한다. 쓴 양은 다시 세기 전에는 알 수 없다.
 * stock: 센 기록, items: summarizeItems의 결과, orders: 발주 기록
 */
export function stockRows(stock, items, orders) {
  const rows = new Map(items.map((i) => [i.key, { key: i.key, name: i.name, unit: i.unit, usual: i.usual, qty: null, low: 1, day: null }]))
  for (const s of stock) rows.set(s.key, { usual: rows.get(s.key)?.usual ?? null, ...s })
  return [...rows.values()].map((row) => {
    if (row.day == null) return { ...row, bought: 0, have: null, status: 'none' }
    const bought = sum(orders.filter((o) => o.day > row.day), (o) => sum(o.items.filter((i) => itemKey(i) === row.key), (i) => i.qty))
    const have = Math.round((row.qty + bought) * 10) / 10
    return { ...row, bought, have, status: have <= 0 ? 'out' : have <= row.low ? 'low' : 'ok' }
  }).sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name, 'ko'))
}

export const SALES = [['card', '카드'], ['cash', '현금'], ['delivery', '배달 앱'], ['other_sales', '그 밖의 매출']]
export const COSTS = [['food', '재료비'], ['labor', '인건비'], ['rent', '임대료'], ['utility', '공과금'], ['fee', '수수료'], ['ads', '홍보비'], ['other', '그 밖']]
export const categoryName = Object.fromEntries([...SALES, ...COSTS])

/**
 * 한 달 가계부. 재료비에는 발주 기록을, 인건비에는 급여 지급 기록(준 날 기준)을 더한다.
 */
export function monthBook({ ledger, orders, pays }, month) {
  const entries = ledger.filter((e) => e.day.startsWith(month))
  const of = (category) => sum(entries.filter((e) => e.category === category), (e) => e.amount)
  const auto = {
    food: Math.round(sum(orders.filter((o) => o.day.startsWith(month)), (o) => orderTotal(o.items))),
    labor: sum(pays.filter((p) => p.paidOn.startsWith(month)), (p) => p.amount),
  }
  const sales = SALES.map(([key, name]) => ({ key, name, amount: of(key) }))
  const costs = COSTS.map(([key, name]) => ({ key, name, amount: of(key) + (auto[key] ?? 0), auto: auto[key] ?? 0 }))
  const salesTotal = sum(sales, (s) => s.amount)
  const costTotal = sum(costs, (c) => c.amount)
  return { month, entries, sales, costs, salesTotal, costTotal, profit: salesTotal - costTotal, days: new Set(entries.filter((e) => e.kind === 'sales').map((e) => e.day)).size }
}

/** 기록이 있는 달부터 이번 달까지, 최대 여섯 달 */
export function monthList(data, today) {
  const now = today.slice(0, 7)
  const first = [...data.ledger.map((e) => e.day), ...data.orders.map((o) => o.day), ...data.pays.map((p) => p.paidOn)]
    .reduce((min, day) => (day.slice(0, 7) < min ? day.slice(0, 7) : min), now)
  const months = []
  for (let m = now; months.length < 6 && m >= first; m = shiftMonth(m, -1)) months.unshift(m)
  return months
}
