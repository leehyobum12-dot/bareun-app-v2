// 마트 평균 가격과 내가 산 가격을 견준다. 화면이 없는 순수 함수만 둔다.
// 마트 가격: { item: '식용유', names: ['식용유', '콩기름'], day, per: '1L', price, goods: ['백설 콩기름(1.5L)'] }  retail-prices 함수가 만든다
import { daysBetween } from '../../../shared/utils/day.js'
import { pricePer } from './places.js'
import { squash } from './supply.js'

const FRESH = 60 // 이보다 오래전에 산 가격은 견주지 않는다
const BRANDS = /^(백설|오뚜기|해표|청정원|큐원|곰표|샘표|해찬들|순창|동원|하선정|cj)/

/** 품목 이름이 정해 둔 이름과 같을 때만 찾는다. '백설 식용유'처럼 앞에 붙은 상표는 떼고 본다 */
export function findRetail(name, retail) {
  const target = squash(name).replace(/\(.*?\)/g, '')
  const match = (text) => retail.find((r) => r.names.some((n) => squash(n) === text))
  return match(target) ?? match(target.replace(BRANDS, '')) ?? null
}

/** 내가 마지막에 산 가격을 마트와 같은 1kg · 1L · 1개로 바꿔 견준다. 단위를 바꿀 수 없으면 null */
export function againstRetail({ unit, last }, retail, today) {
  if (!last || daysBetween(last.day, today) > FRESH) return null
  const mine = pricePer(unit, last.price)
  if (!mine || mine.per !== retail.per) return null
  const gap = Math.round(retail.price - mine.price)
  // 마트 가격은 평균이라 5% 안쪽 차이는 비슷하다고 본다
  const same = Math.abs(gap) < retail.price * 0.05
  return { price: mine.price, gap: same ? 0 : gap }
}

/** 견준 결과를 짧게. 업소용 큰 포장은 싼 것이 보통이라 싸게 산 쪽은 강조하지 않는다 */
export const retailTag = ({ gap }) => (!gap ? { text: '마트와 비슷', tone: 'calm' }
  : gap > 0 ? { text: '마트보다 싸게 삼', tone: 'calm' } : { text: '마트보다 비싸게 삼', tone: 'up' })
