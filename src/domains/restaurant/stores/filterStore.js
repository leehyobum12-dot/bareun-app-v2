// src/domains/restaurant/stores/filterStore.js

import { create } from 'zustand'
import { FILTER_GROUPS } from '../constants'
import { addRecent, forgetScope, readScope, saveScope } from '../lib/savedScope'
import { readView, saveView } from '../lib/savedView'

const NONE = [] // 매번 새 배열을 만들면 조건이 바뀐 것으로 보고 식당을 다시 고른다
const NO_PICKS = Object.fromEntries(FILTER_GROUPS.map(({ key }) => [key, NONE]))

/*
 * [Zustand] 보는 범위와 식당 검색 필터 상태
 *
 * scope: 어디의 식당을 볼지
 *   null                                  아직 고르지 않음 (어디에서 찾을지 묻는다)
 *   { kind: 'near', radius }              내 주변
 *   { kind: 'region', province, sigungu } 고른 지역. sigungu가 null이면 시·도 전체
 *   { kind: 'spot', regions }             지도를 옮겨 '이 지역에서 찾기'를 누른 곳
 *   { kind: 'all' }                       전국 (검색하기 전에는 지역별 식당 수만 보여 준다)
 *
 * - 컴포넌트 언마운트 후에도 상태 유지 (페이지 이동 후 돌아와도 필터 보존)
 * - 범위를 바꾸면 동네는 초기화
 * - reset: 검색과 필터만 초기화하고 범위는 지킨다
 */
export const useFilterStore = create((set, get) => ({
  ...readScope(), // scope, recent
  search: '',
  emd: '전체 동네',
  // food, storeKind, cert: 묶음(FILTER_GROUPS)마다 고른 값들. 여러 개 고를 수 있고, 없으면 빈 배열
  // viewMode: 'map'(지도, 기본) | 'list'(목록) | 'hidden'(목록을 숨긴 지도). 상세를 갔다 오거나 새로고침해도 유지
  ...readView(),

  /** 손님이 직접 고른 범위(내 주변, 지역)만 다음에도 기억한다 */
  setScope: (scope) => {
    const recent = scope.kind === 'region' ? addRecent(get().recent, scope) : get().recent
    if (scope.kind === 'near' || scope.kind === 'region') saveScope(scope, recent)
    set({ scope, recent, emd: '전체 동네' })
  },
  /** 위치를 알 수 없을 때처럼 다시 물어야 할 때 */
  askScope: () => set({ scope: null, emd: '전체 동네' }),
  forgetScope: () => {
    forgetScope()
    set({ scope: null, recent: [] })
  },

  setViewMode: (v) => set({ viewMode: v }),
  setSearch: (v) => set({ search: v }),
  setEmd: (v) => set({ emd: v }),
  setPicks: (key, values) => set({ [key]: values.length ? values : NONE }),
  /** 고르거나 뺀다. 고른 순서와 상관없이 같은 조건이면 받아 둔 식당을 다시 쓰도록 화면에 놓인 순서로 둔다 */
  togglePick: (key, value) => set((now) => {
    const { options } = FILTER_GROUPS.find((g) => g.key === key)
    const values = options.map((o) => o.value).filter((v) => (v === value) !== now[key].includes(v))
    return { [key]: values.length ? values : NONE }
  }),
  reset: () => set({ search: '', emd: '전체 동네', ...NO_PICKS }),
}))

useFilterStore.subscribe(saveView)
