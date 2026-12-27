// src/domains/owner/lib/storeSearch.js — 사장님이 우리 가게를 이름이나 주소로 찾는다

import { districtOf } from '../../../shared/constants/region.js'

/** 띄어쓰기, 괄호, 문장 부호, 대소문자를 무시한다: '비비큐(BBQ) 대정점' → '비비큐bbq대정점' */
const squash = (text) => String(text ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** 모든 주소 앞에 붙는 말이라, 그대로 두면 '제주'로 찾을 때 모든 가게가 나온다 */
export const shortAddress = (text) => String(text ?? '').replace(/^제주특별자치도\s*/, '')

const addressOf = (s) => squash(`${shortAddress(s.road_name)} ${shortAddress(s.lot_num)}`)

/** 이름이 똑같은 가게, 그 말로 시작하는 가게, 이름에 든 가게, 주소로 찾은 가게 순서 */
function rank(store, whole, words) {
  const name = squash(store.store_name)
  if (name === whole) return 0
  if (name.startsWith(whole)) return 1
  if (name.includes(whole)) return 2
  const text = `${name} ${addressOf(store)}`
  if (words.every((w) => name.includes(w))) return 3
  return text.includes(whole) || words.every((w) => text.includes(w)) ? 4 : null
}

export function findStores(stores, term) {
  const whole = squash(term)
  if (!whole) return []
  const words = term.split(/\s+/).map(squash).filter(Boolean)
  return stores
    .map((store) => ({ store, at: rank(store, whole, words) }))
    .filter(({ at }) => at !== null)
    .sort((a, b) => a.at - b.at || a.store.store_name.localeCompare(b.store.store_name, 'ko'))
    .map(({ store }) => store)
}

const pairs = (text) => new Set(Array.from({ length: Math.max(text.length - 1, 0) }, (_, i) => text.slice(i, i + 2)))

/** 두 글자씩 끊어 얼마나 겹치는지 (0~1, Dice 계수) */
function likeness(a, b) {
  if (!a.size || !b.size) return 0
  let same = 0
  for (const pair of a) if (b.has(pair)) same += 1
  return (2 * same) / (a.size + b.size)
}

const LIKE_ENOUGH = 0.35

/** 찾은 가게가 없을 때 보여 줄 이름이 비슷한 가게 */
export function similarStores(stores, term, limit = 5) {
  const wanted = pairs(squash(term))
  return stores
    .map((store) => ({ store, like: likeness(wanted, pairs(squash(store.store_name))) }))
    .filter(({ like }) => like >= LIKE_ENOUGH)
    .sort((a, b) => b.like - a.like)
    .slice(0, limit)
    .map(({ store }) => store)
}

/** 입력하는 동안 보여 줄 가게. 한글은 '해장'을 쓰는 중에 '해자'가 되므로, 없으면 마지막 글자를 빼고 다시 찾는다 */
export function suggestStores(stores, text, limit = 6) {
  const term = text.trim()
  const found = findStores(stores, term)
  return (found.length || term.length < 2 ? found : findStores(stores, term.slice(0, -1))).slice(0, limit)
}

/** 가게가 있는 지역과 수: [{ district: '제주시', total: 3, places: [['연동', 2], ['애월읍', 1]] }] */
export function areasOf(stores) {
  const areas = new Map()
  for (const store of stores) {
    const district = districtOf(store)
    if (!district) continue
    const area = areas.get(district) ?? { district, total: 0, places: new Map() }
    area.total += 1
    if (store.emd) area.places.set(store.emd, (area.places.get(store.emd) ?? 0) + 1)
    areas.set(district, area)
  }
  return [...areas.values()]
    .sort((a, b) => b.total - a.total)
    .map((area) => ({ ...area, places: [...area.places].sort(([a], [b]) => a.localeCompare(b, 'ko')) }))
}

/** area: '제주시' 또는 '제주시 연동' */
export function inArea(stores, area) {
  if (!area) return stores
  const [district, place] = area.split(' ')
  return stores.filter((s) => districtOf(s) === district && (!place || s.emd === place))
}
