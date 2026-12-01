// src/domains/restaurant/lib/regionTree.js
//
// list_region_options() RPC 결과(공개 가게 기준 si/sigungu/emd/cnt)를
// 지역 드롭다운용 트리로 변환한다. DB에 실제로 있는 이름(법정동 표기)만 노출 →
// 전국 데이터가 들어와도 하드코딩 목록 수정 없이 동작.

const byKo = (a, b) => a.localeCompare(b, 'ko')
const sortedUnique = (set) => [...set].sort(byKo)

/**
 * 시도 select 옵션: 상수 순서(DISTRICTS)를 따르되 데이터 없는 시도는 숨기고,
 * 상수에 없는 시도(예: 행정구역 통합으로 새로 생긴 '전남광주통합특별시')는 뒤에 붙인다.
 * 현재 선택값은 항상 유지한다.
 * @param {string[]} districts  '전체 지역' 포함 상수 목록
 * @param {string[]} dataSidos  buildRegionTree().sidos
 * @param {string} selected
 */
export function sidoSelectOptions(districts, dataSidos, selected) {
  const known = districts.filter((d, i) => i === 0 || dataSidos.includes(d) || d === selected)
  const extra = dataSidos.filter((s) => !districts.includes(s))
  return [...known, ...extra]
}

/**
 * @param {Array<{si?: string|null, sigungu?: string|null, emd?: string|null, cnt?: number}>} rows
 * @returns {{ sidos: string[], sigunguBySi: Record<string,string[]>, emdBySigungu: Record<string,string[]> }}
 *   emdBySigungu 키 = `${si}|${sigungu}`
 */
export function buildRegionTree(rows) {
  const sidos = new Set()
  const sgg = {}
  const emd = {}

  for (const { si, sigungu, emd: e } of rows ?? []) {
    if (!si) continue
    sidos.add(si)
    if (!sigungu) continue
    ;(sgg[si] ??= new Set()).add(sigungu)
    if (!e) continue
    ;(emd[`${si}|${sigungu}`] ??= new Set()).add(e)
  }

  return {
    sidos: sortedUnique(sidos),
    sigunguBySi: Object.fromEntries(Object.entries(sgg).map(([k, v]) => [k, sortedUnique(v)])),
    emdBySigungu: Object.fromEntries(Object.entries(emd).map(([k, v]) => [k, sortedUnique(v)])),
  }
}
