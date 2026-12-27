// domains/restaurant/map/tokens.js — 캔버스와 지도 그림은 CSS 변수를 직접 읽지 못해 tokens.css의 값을 꺼내 쓴다
// 값은 tokens.css 한 곳에만 두고, 여기 적은 값은 그 파일을 못 읽을 때(테스트 등)만 쓴다

const FALLBACK = {
  '--brand-600': '#C8430C',
  '--brand-700': '#A3350A',
  '--ink-900': '#3A1D0C',
  '--info-600': '#1C66A5',
  '--safe-600': '#1B7A43',
  '--warn-600': '#955800',
  '--danger-600': '#BA2D20',
  '--surface': '#FFFFFF',
};

/** tokens.css의 색 하나. 문서가 없거나 비어 있으면 위의 값 */
export function token(name) {
  const value = typeof document === 'undefined'
    ? ''
    : getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || FALLBACK[name];
}
