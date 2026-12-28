// 적다가 만 것을 이 창에만 남겨 둔다. 주방에서 전화를 받거나 화면이 새로 열려도 이어서 적게 한다.
// 창을 닫거나 로그아웃하면 지워진다 (core/security/cleanup.js). 저장소를 막아 둔 브라우저에서는 조용히 넘어간다
const makeDraft = (key) => ({
  get(storeId) {
    try {
      const draft = JSON.parse(sessionStorage.getItem(key))
      return draft?.storeId === storeId ? draft : null
    } catch { return null }
  },
  set(draft) {
    try { sessionStorage.setItem(key, JSON.stringify(draft)) } catch { /* 위와 같다 */ }
  },
  clear() {
    try { sessionStorage.removeItem(key) } catch { /* 위와 같다 */ }
  },
})

export const supplyDraft = makeDraft('supply-draft')
export const menuDraft = makeDraft('menu-draft')
export const sayDraft = makeDraft('say-draft')
