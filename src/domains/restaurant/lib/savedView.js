// 고른 음식과 보기 방식. 새로고침해도 남고, 창을 닫으면 잊는다
const KEY = 'home-view';

/** 저장해 둔 것 가운데 글자(또는 없음)인 것만 되살린다 */
export function readView() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    const text = (v) => (typeof v === 'string' ? v : null);
    return {
      food: text(saved.food),
      storeKind: text(saved.storeKind),
      cert: text(saved.cert),
      viewMode: ['list', 'hidden'].includes(saved.viewMode) ? saved.viewMode : 'map',
    };
  } catch {
    return { food: null, storeKind: null, cert: null, viewMode: 'map' };
  }
}

export function saveView({ food, storeKind, cert, viewMode }) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ food, storeKind, cert, viewMode }));
  } catch { /* 이번에만 기억한다 */ }
}
