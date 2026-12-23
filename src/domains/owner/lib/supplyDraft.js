// 적다가 만 발주를 이 창에만 남겨 둔다. 주방에서 전화를 받거나 화면이 새로 열려도 이어서 적게 한다.
// 창을 닫거나 로그아웃하면 지워진다 (core/security/cleanup.js)
export const SUPPLY_DRAFT_KEY = 'supply-draft'

export function getSupplyDraft(storeId) {
  try {
    const draft = JSON.parse(sessionStorage.getItem(SUPPLY_DRAFT_KEY))
    return draft?.storeId === storeId ? draft : null
  } catch {
    return null
  }
}
export function setSupplyDraft(draft) {
  try { sessionStorage.setItem(SUPPLY_DRAFT_KEY, JSON.stringify(draft)) } catch { /* 저장소를 막아 둔 브라우저 */ }
}
export function clearSupplyDraft() {
  try { sessionStorage.removeItem(SUPPLY_DRAFT_KEY) } catch { /* 위와 같다 */ }
}
