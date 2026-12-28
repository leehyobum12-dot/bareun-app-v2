// 산 곳끼리 가격을 견준다. 화면이 없는 순수 함수만 둔다.
// 가격은 자주 바뀌므로 곳마다 가장 최근에 산 가격만 쓰고, 오래된 가격은 견주지 않는다
import { daysBetween } from '../../../shared/utils/day.js'
import { counter, itemKey, squash, usualGap } from './supply.js'

const AMOUNT = /(\d+(?:\.\d+)?)\s*(kg|킬로|g|그램|ml|l|리터|구|개|입|알)(?![a-z])/gi
const SCALE = { kg: ['g', 1000], 킬로: ['g', 1000], g: ['g', 1], 그램: ['g', 1], ml: ['ml', 1], l: ['ml', 1000], 리터: ['ml', 1000] }
/** 견줄 때 쓰는 말과 크기. 무게는 1kg, 부피는 1L, 낱개는 1개 가격으로 */
const BASE = { g: ['1kg', 1000], ml: ['1L', 1000], 개: ['1개', 1] }

/** 단위에 든 양. '10kg 상자' → 10000g. '500g 10봉'처럼 양이 두 번 나오면 뜻이 여럿이라 null */
export function amountOf(unit) {
  const found = [...unit.matchAll(AMOUNT)]
  if (found.length !== 1 || /\d/.test(unit.replace(found[0][0], ''))) return null
  const [measure, scale] = SCALE[found[0][2].toLowerCase()] ?? ['개', 1]
  const size = Number(found[0][1]) * scale
  return size > 0 ? { size, measure } : null
}

/** 한 단위 가격을 1kg, 1L, 1개 가격으로. 바꿀 수 없으면 null */
export function pricePer(unit, price) {
  const amount = amountOf(unit)
  if (!amount) return null
  const [per, base] = BASE[amount.measure]
  return { per, price: price * base / amount.size }
}

/** 단위가 달라도 1kg, 1L, 1개로 바꿀 수 있으면 같은 묶음. 바꿀 수 없으면 단위까지 같아야 한다 */
const groupOf = (item) => {
  const amount = amountOf(item.unit)
  return amount ? { key: `${squash(item.name)}|${amount.measure}`, per: BASE[amount.measure][0], rate: BASE[amount.measure][1] / amount.size }
    : { key: itemKey(item), per: `1${counter(item.unit)}`, rate: 1 }
}

/** 며칠 안에 산 가격까지 견줄지. 자주 사는 채소는 2주, 가끔 사는 식용유는 두 달까지 */
const windowOf = (days) => Math.min(60, Math.max(14, (usualGap(days) ?? 15) * 2))

/** 적어 둔 산 곳. 최근에 쓴 순서 */
export function knownPlaces(orders) {
  const map = new Map()
  for (const order of [...orders].sort((a, b) => b.day.localeCompare(a.day))) {
    for (const { place } of order.items) if (place && !map.has(squash(place))) map.set(squash(place), place)
  }
  return [...map.values()]
}

/**
 * 이 품목을 산 곳들. 싼 곳이 앞에, 오래된 가격은 뒤에 온다.
 * best는 최근 가격이 두 곳 이상 있고 정말 차이가 날 때만 있다. saving은 그다음으로 싼 곳과의 차이
 */
export function comparePlaces(item, orders, today) {
  const group = groupOf(item)
  const days = new Set()
  const latest = new Map()
  for (const order of [...orders].sort((a, b) => b.day.localeCompare(a.day))) {
    for (const line of order.items) {
      const { key, rate } = groupOf(line)
      if (key !== group.key) continue
      days.add(order.day)
      if (!line.place || !line.price) continue
      const price = line.price * rate
      const seen = latest.get(squash(line.place))
      if (!seen) latest.set(squash(line.place), { place: line.place, day: order.day, price, unit: line.unit })
      else if (seen.day === order.day && price < seen.price) Object.assign(seen, { price, unit: line.unit })
    }
  }
  const within = windowOf([...days])
  const offers = [...latest.values()].map((o) => ({ ...o, old: daysBetween(o.day, today) > within }))
    .sort((a, b) => a.old - b.old || a.price - b.price)
  const fresh = offers.filter((o) => !o.old)
  const saving = fresh.length > 1 ? Math.round(fresh[1].price - fresh[0].price) : 0
  return { offers, per: group.per, within, compared: fresh.length, saving, best: saving > 0 ? fresh[0] : null }
}

/** 고른 곳보다 싸게 산 곳. 지금 적은 가격이 있으면 그 가격과 견준다 */
export function cheaperThan({ name, unit, price, place }, orders, today) {
  if (!place || !price) return null
  const { offers, per } = comparePlaces({ name, unit }, orders, today)
  const other = offers.find((o) => !o.old && squash(o.place) !== squash(place))
  if (!other) return null
  const saving = Math.round(price * groupOf({ name, unit }).rate - other.price)
  return saving > 0 ? { ...other, per, saving } : null
}

/** 그곳에서 이 단위로 마지막에 산 가격. 없으면 null */
export function lastPriceAt(item, place, orders) {
  let found = null
  for (const order of orders) {
    for (const line of order.items) {
      if (line.price && line.place && squash(line.place) === squash(place) && itemKey(line) === itemKey(item) && (!found || order.day > found.day)) found = { day: order.day, price: line.price }
    }
  }
  return found?.price ?? null
}

/** 산 곳을 견줘 더 싼 곳을 찾은 품목. 단위만 다른 같은 품목은 결과가 같으니 한 번만 남긴다 */
export const cheaperPlaces = (items, orders, today) =>
  [...new Map(items.map((item) => ({ item, ...comparePlaces(item, orders, today) }))
    .filter((c) => c.best).map((c) => [`${c.item.name}|${c.per}|${c.best.place}`, c])).values()]

/**
 * 최근 days일 동안 산 것을, 지금 견줄 수 있는 가장 싼 곳 값으로 샀다면 덜 썼을 금액(원)
 * - 가장 싼 곳은 comparePlaces의 best와 같다: 최근 가격이 두 곳 이상 있고 차이가 날 때만 있다
 * - 견줄 곳이 없는 품목은 빼고, 이미 더 싸게 산 줄은 0으로 친다
 */
export function missedSaving(items, orders, today, days = 30) {
  const best = new Map()
  for (const item of items) {
    const { best: low } = comparePlaces(item, orders, today)
    if (low) best.set(groupOf(item).key, low.price)
  }
  let total = 0
  for (const order of orders) {
    if (daysBetween(order.day, today) > days) continue
    for (const line of order.items) {
      if (!line.price || !line.qty) continue
      const { key, rate } = groupOf(line)
      const low = best.get(key)
      if (low == null) continue
      const extra = (line.price - low / rate) * line.qty
      if (extra > 0) total += extra
    }
  }
  return Math.round(total)
}
