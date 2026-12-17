// shared/utils/sodium.js — 나트륨 구간 판별
// 경계값 근거(2026-12-15 확정): 하루 권고량 2,000mg(WHO·한국인 영양소
// 섭취기준)의 약 1/3이 한 끼 예산이라 700mg 이하를 "낮음"으로 보고,
// 1,500mg은 하루 권고량의 75%이자 외식 한 끼 평균 수준이라 그 초과를
// "높음"으로 본다. 절대적 안전 기준이 아니라 하루 예산 대비 비중이다.
export const SODIUM_DAILY_MG = 2000;

export const SODIUM_LEVELS = [
  { max: 700, cls: 'na-safe', label: '낮음' },
  { max: 1500, cls: 'na-warn', label: '보통' },
  { max: Infinity, cls: 'na-danger', label: '높음' },
];

/** 표시 가능한 나트륨 구간. 결측·0 이하·숫자 아님은 null(정보 없음) */
export function sodiumLevel(sodium) {
  const value = Number(sodium);
  if (sodium == null || sodium === '' || Number.isNaN(value) || value <= 0) return null;
  return SODIUM_LEVELS.find(l => value <= l.max) ?? SODIUM_LEVELS[2];
}

/** 하루 권고량(2,000mg) 대비 비율(%). 표시 불가 값은 null */
export function sodiumDailyPercent(sodium) {
  if (!sodiumLevel(sodium)) return null;
  return Math.round((Number(sodium) / SODIUM_DAILY_MG) * 100);
}
