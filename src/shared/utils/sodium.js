// shared/utils/sodium.js — 나트륨 구간 판별
// 경계값(800/1500mg)은 근거 재검토 중이라 이번에는 바꾸지 않는다.
export const SODIUM_LEVELS = [
  { max: 800, cls: 'na-safe', label: '낮음' },
  { max: 1500, cls: 'na-warn', label: '보통' },
  { max: Infinity, cls: 'na-danger', label: '높음' },
];

/** 표시 가능한 나트륨 구간. 결측·0 이하·숫자 아님은 null(정보 없음) */
export function sodiumLevel(sodium) {
  const value = Number(sodium);
  if (sodium == null || sodium === '' || Number.isNaN(value) || value <= 0) return null;
  return SODIUM_LEVELS.find(l => value < l.max) ?? SODIUM_LEVELS[2];
}
