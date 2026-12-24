// 투표 링크와 이 기기의 투표 번호
import { MAX_PICKS } from './draw.js'

const KEY = 'group-picks'
const KEEP_MS = 7 * 24 * 60 * 60 * 1000 // DB에서 지워지는 때와 같다

/*
 * 식당 번호는 주소의 # 뒤에 둔다. 브라우저가 # 뒤를 서버로 보내지 않아, 고른 식당으로 위치가 드러나지 않는다.
 */
export const ballotPath = (id, storeIds) => `/pick/${id}#${storeIds.join('.')}`

/** # 뒤의 식당 번호. 잘렸거나 모양이 다르면 null */
export function readStoreIds(hash) {
  const parts = hash.replace(/^#/, '').split('.')
  const ok = parts.length >= 2 && parts.length <= MAX_PICKS && parts.every((s) => /^[1-9]\d{0,14}$/.test(s)) && new Set(parts).size === parts.length
  return ok ? parts.map(Number) : null
}

export const isPickId = (id) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id ?? '')

/** 표를 식당마다 센다. top은 혼자 가장 많이 받은 식당의 자리(없으면 -1) */
export function countVotes(votes, options) {
  const rows = Array.from({ length: options }, (_, i) => {
    const chose = votes.filter((v) => v.choices.includes(i + 1))
    return { count: chose.length, names: chose.map((v) => v.name).filter(Boolean), unnamed: chose.filter((v) => !v.name).length }
  })
  const best = Math.max(...rows.map((r) => r.count))
  const leaders = rows.filter((r) => r.count === best)
  return { rows, top: votes.length > 1 && best > 0 && leaders.length === 1 ? rows.indexOf(leaders[0]) : -1 }
}

/* ── 이 기기에서 만들거나 연 투표. 투표마다 다른 번호를 써서 서로 이어지지 않게 한다 ── */
const inMemory = new Map() // 저장소를 막아 둔 브라우저에서는 창을 닫을 때까지만 기억한다

const read = () => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY)) ?? []
    return list.filter((p) => Date.now() - p.at < KEEP_MS)
  } catch {
    return [...inMemory.values()]
  }
}

export const myBallots = read

/** 이 투표에서 쓰는 내 번호. 처음 여는 투표면 새로 만든다 */
export function voterOf(id, storeIds) {
  const list = read()
  const known = list.find((p) => p.id === id) ?? inMemory.get(id)
  if (known) return known.voter
  const mine = { id, stores: storeIds, voter: crypto.randomUUID(), at: Date.now() }
  inMemory.set(id, mine)
  try { localStorage.setItem(KEY, JSON.stringify([mine, ...list].slice(0, 20))) } catch { /* 창을 닫을 때까지만 */ }
  return mine.voter
}

export function forgetBallots(id) {
  if (id) inMemory.delete(id)
  else inMemory.clear()
  try {
    if (id) localStorage.setItem(KEY, JSON.stringify(read().filter((p) => p.id !== id)))
    else localStorage.removeItem(KEY)
  } catch { /* 저장한 것이 없다 */ }
}
