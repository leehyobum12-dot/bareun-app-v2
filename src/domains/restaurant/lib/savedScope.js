// domains/restaurant/lib/savedScope.js — 마지막으로 고른 범위와 최근 본 지역. 이 기기에만 남긴다
// 내 주변은 '내 주변을 골랐다'는 것만 남기고 위치는 저장하지 않는다

const KEY = 'home-scope';
const RECENT_MAX = 3;

const isRegion = (r) => typeof r?.province === 'string' && (r.sigungu === null || typeof r.sigungu === 'string');

/** @returns {{ scope: object | null, recent: object[] }} */
export function readScope() {
  try {
    const { scope, recent } = JSON.parse(localStorage.getItem(KEY));
    return {
      scope: scope?.kind === 'near' ? { kind: 'near', radius: 3000 }
        : scope?.kind === 'region' && isRegion(scope) ? { kind: 'region', province: scope.province, sigungu: scope.sigungu }
        : null,
      recent: Array.isArray(recent) ? recent.filter(isRegion).slice(0, RECENT_MAX) : [],
    };
  } catch {
    return { scope: null, recent: [] };
  }
}

export function saveScope(scope, recent) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ scope: scope.kind === 'near' ? { kind: 'near' } : scope, recent }));
  } catch { /* 이번에만 기억한다 */ }
}

export function forgetScope() {
  try { localStorage.removeItem(KEY); } catch { /* 저장한 것이 없다 */ }
}

export const addRecent = (recent, { province, sigungu }) =>
  [{ province, sigungu }, ...recent.filter((r) => r.province !== province || r.sigungu !== sigungu)].slice(0, RECENT_MAX);
