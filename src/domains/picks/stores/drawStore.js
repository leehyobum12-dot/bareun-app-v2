import { create } from 'zustand'
import { draw, MAX_PICKS } from '../lib/draw'
import { dishKind } from '@/shared/utils/dish'

/*
 * [Zustand] '오늘 여기 어때요'에 나온 식당
 * - 상세를 보고 돌아와도 그대로 있게 화면 밖에 둔다
 * - area: 어디에서 뽑을지. null이면 아직 고르지 않음
 *   { kind: 'region', province, sigungu } | { kind: 'near', at: [위도, 경도] } | { kind: 'saved' }
 * - 내 위치(at)가 있을 수 있어 기기에 저장하지 않는다 (새로고침하면 사라짐)
 * - list: [{ store, keep }]. keep이면 다시 뽑아도 남는다
 */
export const useDrawStore = create((set, get) => ({
  area: null,
  list: null, // 아직 한 번도 뽑거나 담지 않았으면 null
  stale: true, // 처음이거나 지역을 바꿔 화면이 새로 뽑아야 하면 true
  seen: new Set(),
  unpicked: [], // 저장한 식당의 같이 고르기에서 이번 투표에 넣지 않기로 한 번호
  round: 0, // 다시 뽑을 때마다 카드를 새로 나타나게 한다

  /** 지역을 바꾸면 새로 뽑는다. 처음 정할 때는 상세에서 담아 둔 식당을 그대로 둔다 */
  setArea: (area) => set((s) => ({ area, stale: s.area ? true : s.stale })),

  /** 고정하지 않은 자리를 새로 채운다. 바뀐 식당이 있으면 true */
  redraw: (pool) => {
    const { list, seen, round } = get()
    const before = list ?? []
    const stores = draw({ pool, slots: before.map((p) => (p.keep ? p.store : null)), seen, kindOf: dishKind })
    const next = stores.map((store) => ({ store, keep: before.some((p) => p.keep && p.store.id === store.id) }))
    set({ list: next, seen: new Set([...seen, ...stores.map((s) => s.id)]), round: round + 1, stale: false })
    return next.some((p) => !before.some((b) => b.store.id === p.store.id))
  },

  setUnpicked: (unpicked) => set({ unpicked }),
  toggleKeep: (id) => set((s) => ({ list: s.list.map((p) => (p.store.id === id ? { ...p, keep: !p.keep } : p)) })),
  remove: (id) => set((s) => ({ list: s.list.filter((p) => p.store.id !== id) })),

  /** 상세에서 직접 담기. 자리가 없으면 false */
  add: (store) => {
    const list = get().list ?? []
    if (list.some((p) => p.store.id === store.id)) return true
    if (list.length >= MAX_PICKS) return false
    set({ list: [...list, { store, keep: true }], seen: new Set([...get().seen, store.id]), stale: false })
    return true
  },
}))
