// 앱 소개 화면을 보여 줄지. 이 기기에서 한 번 시작하면 다음부터는 바로 식당 화면이 열린다
const KEY = 'intro-seen'

let seen = false
try { seen = localStorage.getItem(KEY) === '1' } catch { /* 저장소를 막아 둔 브라우저에서는 열 때마다 한 번 보인다 */ }

export const introSeen = () => seen

/** 이번에 여는 동안만 건너뛴다. 식당 링크로 들어온 손님이 상세를 닫았을 때 소개가 끼어들지 않게 한다 */
export const skipIntro = () => { seen = true }

/** 소개를 보고 시작했다. 다시 보이지 않게 기억한다 */
export function finishIntro() {
  seen = true
  try { localStorage.setItem(KEY, '1') } catch { /* 이번에만 */ }
}
