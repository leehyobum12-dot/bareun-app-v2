// src/core/lib/chunkReload.js
//
// 새 버전이 배포되면 이미 열려 있던 화면이 찾는 예전 파일은 서버에 없다.
// 그때 오류 화면 대신 한 번 새로고침해 새 버전을 받는다.
// 서비스 워커가 옛 화면을 저장해 두고 있으면 새로고침해도 또 옛 화면이므로, 새 버전으로 바뀔 때까지 잠깐 기다린다.
// 새로고침해도 실패하면(인터넷 끊김 등) 반복하지 않고 오류 안내 화면에 맡긴다.

const KEY = 'chunk_reload_at'
const COOLDOWN_MS = 60 * 1000
const NEW_VERSION_WAIT_MS = 15 * 1000

/** 새 버전으로 바뀌면 끝난다. 확인하는 요청이 멈춰도 정한 시간까지만 기다린다 */
function newVersionReady() {
  const sw = navigator.serviceWorker
  if (!sw?.controller) return Promise.resolve()
  const changed = new Promise((resolve) => { sw.addEventListener('controllerchange', resolve, { once: true }) })
  const check = async () => {
    const registration = await sw.getRegistration()
    await registration?.update().catch(() => {})
    // 새 버전이 없거나 이미 바뀌었으면 기다릴 것이 없다
    if (registration?.installing || registration?.waiting || registration?.active?.state === 'activating') await changed
  }
  const timeout = new Promise((resolve) => { setTimeout(resolve, NEW_VERSION_WAIT_MS) })
  return Promise.race([check().catch(() => {}), timeout])
}

let reloading = false
/** 새 버전을 기다리는 중이면 오류 안내 대신 불러오는 표시를 보여 준다 */
export const isReloading = () => reloading

export function reloadOnMissingChunk() {
  window.addEventListener('vite:preloadError', (event) => {
    if (!navigator.onLine) return
    try {
      const last = Number(sessionStorage.getItem(KEY) ?? 0)
      if (Date.now() - last < COOLDOWN_MS) return
      sessionStorage.setItem(KEY, String(Date.now()))
    } catch {
      return // 저장소를 못 쓰면 무한 새로고침을 막을 수 없으므로 시도하지 않는다
    }
    event.preventDefault()
    reloading = true
    newVersionReady().finally(() => window.location.reload())
  })
}
