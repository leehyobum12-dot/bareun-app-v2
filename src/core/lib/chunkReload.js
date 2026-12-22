// src/core/lib/chunkReload.js
//
// 새 버전이 배포되면 이미 열려 있던 화면이 찾는 예전 파일은 서버에 없다.
// 그때 오류 화면 대신 한 번 새로고침해 새 버전을 받는다.
// 새로고침해도 실패하면(인터넷 끊김 등) 반복하지 않고 오류 안내 화면에 맡긴다.

const KEY = 'chunk_reload_at'
const COOLDOWN_MS = 60 * 1000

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
    window.location.reload()
  })
}
