// src/core/lib/freshVersion.js
//
// 서비스 워커는 저장해 둔 화면을 먼저 보여 주고 새 버전은 뒤에서 받는다.
// 그래서 배포 뒤 첫 방문에는 옛 화면이 남는다. 새 버전 준비가 끝났을 때
// 아직 아무것도 누르지 않았다면 새로고침해 바로 새 화면을 보여 준다.
// 이미 쓰고 있었다면 입력하던 내용이 사라지지 않게 두고, 다음에 열 때 바뀐다.

const TOUCHED = ['pointerdown', 'keydown', 'wheel']

export function reloadOnNewVersion() {
  const sw = navigator.serviceWorker
  if (!sw?.controller) return // 처음 설치하는 방문은 이미 새 화면이다
  if (new URLSearchParams(window.location.search).has('code')) return // 로그인하고 돌아온 처리를 끊지 않는다

  const stop = () => {
    sw.removeEventListener('controllerchange', reload)
    TOUCHED.forEach((type) => window.removeEventListener(type, stop, true))
  }
  const reload = () => {
    stop()
    window.location.reload()
  }
  sw.addEventListener('controllerchange', reload)
  TOUCHED.forEach((type) => window.addEventListener(type, stop, { capture: true, passive: true }))
}
