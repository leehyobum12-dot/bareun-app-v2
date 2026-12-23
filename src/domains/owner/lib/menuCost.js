// 메뉴 노트의 재료비 셈. 화면이 없는 순수 함수만 둔다.
// 재료: { name, unit, price, size, measure, use }  price는 한 단위 가격, size는 한 단위에 든 양, use는 만들 때 쓰는 양
import { itemKey } from './supply.js'

export const MEASURES = ['g', 'ml', '개']

/** 단위에 적힌 양. '15kg 망' → 15000g, '1.8L 병' → 1800ml, '30구 판' → 30개, '상자' → 1개 */
export function packOf(unit) {
  const found = unit.match(/(\d+(?:\.\d+)?)\s*(kg|킬로|g|그램|ml|l|리터|구|개|입|장|마리|봉|병|매|알)/i)
  const amount = Number(found?.[1])
  if (!(amount > 0)) return { size: 1, measure: '개' }
  const word = found[2].toLowerCase()
  if (['kg', '킬로'].includes(word)) return { size: amount * 1000, measure: 'g' }
  if (['g', '그램'].includes(word)) return { size: amount, measure: 'g' }
  if (['l', '리터'].includes(word)) return { size: amount * 1000, measure: 'ml' }
  if (word === 'ml') return { size: amount, measure: 'ml' }
  return { size: amount, measure: '개' }
}

/** 발주에 적은 품목이면 가장 최근에 산 가격을 쓴다. 재료값이 바뀌면 원가도 따라 바뀐다 */
export const livePrice = (item, bought) =>
  (item.unit ? bought.find((b) => b.key === itemKey(item))?.last?.price : null) ?? null

export const itemCost = ({ price, size, use }) => (price && size > 0 ? (price / size) * use : 0)

/** 한 그릇에 드는 재료비. unknown은 가격을 모르는 재료 수 */
export function costOf({ items, servings, extra }) {
  const sum = items.reduce((total, item) => total + itemCost(item), 0)
  return { cost: Math.round(sum / Math.max(1, servings)) + extra, unknown: items.filter((i) => !i.price && i.use > 0).length }
}

export const withLivePrices = (note, bought) =>
  ({ ...note, items: note.items.map((i) => ({ ...i, price: livePrice(i, bought) ?? i.price })) })

/** 재료비가 판매가의 rate가 되는 가격. 100원 단위로 올린다 */
export const priceFor = (cost, rate) => Math.ceil(cost / rate / 100) * 100
