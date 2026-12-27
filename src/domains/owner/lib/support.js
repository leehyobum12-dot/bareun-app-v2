// 우리 가게에 해당할 만한 지원사업을 고르고 나눈다

// 가게 운영과 거리가 먼 분야는 음식점 이야기가 있을 때만 보여 준다
const OTHER_FIELDS = ['임신·출산', '보육·교육', '주거·자립', '농림축산어업', '보건·의료', '문화·환경']
const FOOD = /음식점|외식|식당|식품접객/

export const isFood = (p) => FOOD.test(`${p.name} ${p.target}`)

/**
 * dated: 끝나는 날이 있는 것(가까운 날부터), local: 우리 지역, national: 전국.
 * 다른 시·군·구의 것과 hidden에 든 것은 뺀다. 음식점이 적힌 것을 앞에 둔다
 */
export function pickPrograms(list, store, hidden = []) {
  const mine = list.filter((p) =>
    (!p.sigungu || store.sigungu?.startsWith(p.sigungu)) &&
    (!OTHER_FIELDS.includes(p.field) || isFood(p)))
  const shown = mine.filter((p) => !hidden.includes(p.id))
    .sort((a, b) => isFood(b) - isFood(a))
  return {
    dated: shown.filter((p) => p.due_end).sort((a, b) => a.due_end.localeCompare(b.due_end)),
    local: shown.filter((p) => !p.due_end && p.sido),
    national: shown.filter((p) => !p.due_end && !p.sido),
    hidden: mine.length - shown.length,
  }
}
