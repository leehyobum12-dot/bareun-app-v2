// src/core/lib/sentry.js
//
// 오류 수집(Sentry) 진입점.
// 본체는 용량이 커서 첫 화면을 늦추지 않도록 페이지가 다 뜬 뒤에 불러오고,
// 그 전에 난 오류는 모아 두었다가 함께 보낸다.
// VITE_SENTRY_DSN이 없으면 본체를 아예 내려받지 않는다.

const DSN = import.meta.env.VITE_SENTRY_DSN

let client = null
const pending = []

export function captureException(error, context) {
  if (!DSN) return
  if (client) client.captureException(error, context)
  else pending.push([error, context])
}

export function initSentry() {
  if (!DSN) return

  const onError = (e) => { if (e.error) captureException(e.error) }
  const onRejection = (e) => captureException(e.reason)
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)

  const load = async () => {
    try {
      const sentry = await import('./sentryClient')
      sentry.start(DSN)
      // 이후의 전역 오류는 Sentry가 직접 잡는다
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
      client = sentry
      pending.splice(0).forEach((args) => client.captureException(...args))
    } catch (e) {
      console.warn('[Sentry] 불러오지 못했습니다.', e)
    }
  }

  if (document.readyState === 'complete') load()
  else window.addEventListener('load', load, { once: true })
}
