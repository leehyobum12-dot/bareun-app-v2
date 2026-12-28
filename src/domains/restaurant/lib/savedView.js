// 고른 조건과 보기 방식. 새로고침해도 남고, 창을 닫으면 잊는다
import { FILTER_GROUPS } from '../constants.js';

const KEY = 'home-view';

/** 저장해 둔 것 가운데 지금도 고를 수 있는 값만 되살린다. 예전에는 하나만 골라 글자로 저장했다 */
export function readView() {
  let saved = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(KEY));
  } catch { /* 저장한 것이 없다 */ }
  const picks = FILTER_GROUPS.map(({ key, options }) => {
    const values = [saved?.[key]].flat();
    return [key, options.map((o) => o.value).filter((v) => values.includes(v))];
  });
  return { ...Object.fromEntries(picks), viewMode: ['list', 'hidden'].includes(saved?.viewMode) ? saved.viewMode : 'map' };
}

export function saveView({ food, storeKind, cert, viewMode }) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ food, storeKind, cert, viewMode }));
  } catch { /* 이번에만 기억한다 */ }
}
