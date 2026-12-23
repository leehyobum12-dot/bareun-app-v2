// src/core/lib/health.js — 앱에서 난 오류와 첫 화면이 보이기까지 걸린 시간을 서버에 센다
//
// - 회원 번호, 방문 번호, 주소의 뒷부분, 입력한 글은 보내지 않는다. 서버는 한 시간 단위로 횟수만 남긴다.
// - 이용 기록과 같은 조건에서만 보낸다: 운영 주소, 시작일 뒤, '이용 기록 남기기'를 끄지 않은 기기.

import { SUPABASE_URL, SUPABASE_ANON_KEY, usageStarted } from '@/core/config/env'
import { captureException } from './sentry'
import { canRecord, isUsageOff, screenOf } from './usage'

const RELEASE = import.meta.env.VITE_RELEASE
const MAX_PROBLEMS = 10      // 한 번 여는 동안 보내는 오류의 가짓수
const SEND_AFTER_MS = 3000   // 이어서 나는 오류를 한 번에 보낸다

// 앱의 잘못이 아닌 것: 인터넷 끊김, 화면을 옮겨 멈춘 요청, 브라우저가 스스로 넘기는 알림, 다른 주소의 코드
const IGNORED = /Failed to fetch|NetworkError|Load failed|network connection|AbortError|aborted|ResizeObserver loop|^Script error\.?$/i

const seen = new Set()
let waiting = []
let speed = null
let timer

/** 오류 글에 섞일 수 있는 개인정보를 지운다: 주소, 이메일, 따옴표 안의 값, 긴 숫자 */
export const cleanMessage = (text) => String(text ?? '')
  .replace(/https?:\/\/\S+/g, '[주소]')
  .replace(/[^\s@]+@[^\s@]+/g, '[메일]')
  .replace(/"[^"]*"|“[^”]*”/g, '"…"')
  .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, '#')
  .replace(/\d{4,}/g, '#')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, 200)

/** 오류가 난 우리 파일과 줄. 확장 프로그램처럼 우리 파일이 아니면 빈 글자 */
export function placeOf(stack, origin) {
  const at = String(stack ?? '').split('\n').find((line) => line.includes(`${origin}/`))
  return at?.match(/\/([\w.-]+\.js(?::\d+){1,2})/)?.[1] ?? ''
}

function send() {
  clearTimeout(timer)
  timer = null
  if (!waiting.length && speed === null) return
  const body = JSON.stringify({ p_release: RELEASE, p_speed: speed, p_problems: waiting })
  waiting = []
  speed = null
  if (!canRecord() || isUsageOff() || !usageStarted()) return
  fetch(`${SUPABASE_URL}/rest/v1/rpc/record_health`, {
    method: 'POST', keepalive: true, body,
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
  }).catch(() => {}) // 오류를 보내다 난 오류까지 쫓지 않는다
}

function add(kind, message, place = '') {
  const key = `${kind}|${message}|${place}`
  if (!message || seen.size >= MAX_PROBLEMS || seen.has(key)) return
  seen.add(key)
  waiting.push({ kind, screen: screenOf(window.location.pathname) ?? 'etc', message, place })
  timer ??= setTimeout(send, SEND_AFTER_MS)
}

function addError(kind, error) {
  const text = `${error?.name ?? ''}: ${error?.message ?? ''}`
  if (IGNORED.test(text) || IGNORED.test(error?.message ?? '')) return
  const place = placeOf(error?.stack, window.location.origin)
  if (kind === 'crash' || place) add(kind, cleanMessage(text), place)
}

/** 오류 안내 화면이 뜬 큰 오류 */
export function reportCrash(error, context) {
  captureException(error, context)
  addError('crash', error)
}

/** 서버가 5xx로 답한 요청. 주소는 기능 이름까지만 남긴다 */
export function reportServerError(input, method, status) {
  try {
    const { pathname } = new URL(typeof input === 'string' ? input : input.url ?? input)
    add('server', `${status} ${method ?? 'GET'} ${pathname.split('/').slice(0, 5).join('/')}`)
  } catch { /* 주소를 읽지 못하면 넘어간다 */ }
}

export function startHealth() {
  window.addEventListener('error', (e) => { if (e.error) addError('error', e.error) })
  window.addEventListener('unhandledrejection', (e) => addError('error', e.reason))
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') send() })

  // 뒤에 숨은 탭에서 열린 화면은 늦게 그려지므로 속도에서 뺀다
  if (document.visibilityState !== 'visible') return
  try {
    new PerformanceObserver((list, observer) => {
      const first = list.getEntriesByName('first-contentful-paint')[0]
      if (!first) return
      observer.disconnect()
      speed = Math.round(first.startTime)
      timer ??= setTimeout(send, SEND_AFTER_MS)
    }).observe({ type: 'paint', buffered: true })
  } catch { /* 속도를 재지 못하는 브라우저 */ }
}
