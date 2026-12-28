// 투표 링크와 이 기기의 투표 번호
import { MAX_PICKS } from './draw.js'

const KEEP_MS = 7 * 24 * 60 * 60 * 1000 // DB에서 지워지는 때와 같다

/** 시·군·구를 다섯 글자로 줄인 값. 링크에 한글 지역 이름을 넣으면 카카오톡에서 아주 길어진다 */
export function regionCode({ province, sigungu }) {
  let hash = 0x811c9dc5 // FNV-1a
  for (const char of `${province} ${sigungu}`) hash = Math.imul(hash ^ char.codePointAt(0), 0x01000193) >>> 0
  return (hash % 36 ** 5).toString(36).padStart(5, '0')
}

/** 고른 식당이 있는 시·군·구들의 값. 지역을 모르는 식당은 뺀다 */
export const regionCodes = (stores) => [...new Set(stores.filter((s) => s.province && s.sigungu).map(regionCode))]

/*
 * 식당 번호와 지역은 주소의 # 뒤에 둔다. 브라우저가 # 뒤를 서버로 보내지 않아, 고른 식당으로 위치가 드러나지 않는다.
 * 받은 사람은 그 지역의 식당을 통째로 받아 번호로 찾는다. 모양: #12.55~k3f9a.0a1b2
 */
export const ballotPath = (id, storeIds, codes = []) => `/pick/${id}#${storeIds.join('.')}${codes.length ? `~${codes.join('.')}` : ''}`

/** # 뒤의 식당 번호와 지역 값 { storeIds, codes }. 잘렸거나 모양이 다르면 null */
export function readBallotHash(hash) {
  const [ids, areas, ...rest] = hash.replace(/^#/, '').split('~')
  const parts = ids.split('.')
  const codes = areas === undefined ? [] : areas.split('.')
  const ok = parts.length >= 2 && parts.length <= MAX_PICKS && parts.every((s) => /^[1-9]\d{0,14}$/.test(s)) && new Set(parts).size === parts.length
    && !rest.length && codes.length <= MAX_PICKS && codes.every((c) => /^[0-9a-z]{5}$/.test(c))
  return ok ? { storeIds: parts.map(Number), codes } : null
}

/** 투표의 식당을 찾으려고 받을 지역들. 지역 값이 없는 옛 링크는 모두 제주 식당이다 */
export const ballotRegions = (codes, index) => (codes.length
  ? index.filter((r) => codes.includes(regionCode(r))).map(({ province, sigungu }) => ({ province, sigungu }))
  : [{ province: '제주특별자치도', sigungu: null }])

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
function ballotsIn(key) {
  const inMemory = new Map() // 저장소를 막아 둔 브라우저에서는 창을 닫을 때까지만 기억한다

  const list = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(key)) ?? []
      return saved.filter((p) => Date.now() - p.at < KEEP_MS)
    } catch {
      return [...inMemory.values()]
    }
  }

  return {
    list,
    /** 이 투표에서 쓰는 내 번호. 처음 여는 투표면 새로 만들고, 다시 열 수 있게 고를 것들(what)과 함께 적는다 */
    voterOf(id, what) {
      const saved = list()
      const known = saved.find((p) => p.id === id) ?? inMemory.get(id)
      if (known) return known.voter
      const mine = { id, ...what, voter: crypto.randomUUID(), at: Date.now() }
      inMemory.set(id, mine)
      try { localStorage.setItem(key, JSON.stringify([mine, ...saved].slice(0, 20))) } catch { /* 창을 닫을 때까지만 */ }
      return mine.voter
    },
    /** id를 주지 않으면 모두 지운다 */
    forget(id) {
      if (id) inMemory.delete(id)
      else inMemory.clear()
      try {
        if (id) localStorage.setItem(key, JSON.stringify(list().filter((p) => p.id !== id)))
        else localStorage.removeItem(key)
      } catch { /* 저장한 것이 없다 */ }
    },
  }
}

export const storeBallots = ballotsIn('group-picks') // { stores: 식당 번호들, codes: 지역 값들 }
export const menuBallots = ballotsIn('menu-picks') // { dishes: 음식들 }

/** 이전 사람의 투표를 모두 잊는다 */
export function forgetBallots() {
  storeBallots.forget()
  menuBallots.forget()
}
