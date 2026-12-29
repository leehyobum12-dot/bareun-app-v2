// src/core/lib/usage.js — 이용 기록: 어디서 와서, 어떤 화면을, 얼마나 썼는지
//
// - 회원 번호, 위치, 건강 정보, 검색어는 보내지 않는다. 로그인 정보도 붙이지 않아 누구의 기록인지 알 수 없다.
// - 약관과 건강 정보 화면은 'signup' 하나로 묶어, 건강 정보를 고치러 온 것인지 드러나지 않게 한다.
// - 사용 시간은 화면이 보이고 1분 안에 만진 동안만 센다. 켜 둔 채 자리를 비운 시간은 빠진다.
// - 어느 언어로 보는지와 기기가 한국 시간대인지(예, 아니요)만 보낸다. 시간대 이름이나 나라는 보내지 않는다.
// - 관리자, 자동 프로그램, 운영 주소가 아닌 곳(개발·미리보기)은 세지 않는다.

import { chosenLanguage } from '@/core/i18n'
import { SUPABASE_URL, SUPABASE_ANON_KEY, USAGE_HOST, usageStarted } from '@/core/config/env'

const ID_KEY = 'usage'
const OFF_KEY = 'usage-off'
const IDLE_MS = 60_000             // 이만큼 만지지 않으면 자리를 비운 것으로 본다
const VISIT_GAP_MS = 30 * 60_000   // 이만큼 쉬었다 오면 새 방문이다
const SEND_EVERY_MS = 60_000
const SETTLE_VIEW_MS = 500         // 로그인 화면으로 넘기는 중간 주소는 조회로 세지 않는다
const INPUTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove', 'scroll']

const SCREENS = { '': 'home', r: 'detail', login: 'login', terms: 'signup', health: 'signup', mypage: 'mypage', alerts: 'mypage', owner: 'owner' }

/** 주소가 어느 화면인지. 가게 번호 같은 뒷부분은 버린다. 관리자 화면은 이용 기록에서 세지 않는다 */
export const screenOf = (pathname) => {
  const first = pathname.split('/')[1]
  return first === 'admin' ? 'admin' : SCREENS[first]
}

/* ── 화면에서 알려 주는 것: 누른 행동과 로그인·가입하게 된 기능 ── */
let live = null        // 기록 중일 때만 있다
let early = []         // 기록을 시작하기 전에 들어온 것
const tell = (type, ...args) => (live ? live[type](...args) : early.push([type, ...args]))

/** 식당에 가려고 누른 것: directions 길찾기, call 전화, kakaomap 카카오맵, reserve 예약 */
export const recordAction = (action) => tell('action', action)

/** 어떤 기능을 쓰려다 왔는지. kind: login 로그인 화면, signup 가입 완료. 서버는 하루 합계만 남긴다 */
export const recordReason = (kind, reason) => tell('reason', kind, reason ?? 'direct')

/* ── 끄기 ── */
export function isUsageOff() {
  try {
    return navigator.globalPrivacyControl === true || localStorage.getItem(OFF_KEY) === '1'
  } catch {
    return true // 저장소를 막아 둔 브라우저는 기록을 원하지 않는 것으로 본다
  }
}

export function setUsageOff(off) {
  if (off) {
    localStorage.setItem(OFF_KEY, '1')
    localStorage.removeItem(ID_KEY)
  } else {
    localStorage.removeItem(OFF_KEY)
  }
}

/* ── 유입 경로: 사이트 이름만 남기고 검색어나 전체 주소는 버린다 ── */
const IN_APP = [[/KAKAOTALK/i, 'kakaotalk'], [/Instagram/i, 'instagram.com'], [/FBAN|FBAV/i, 'facebook.com'], [/NAVER\(inapp/i, 'naver.com']]
// 로그인하고 돌아온 것은 유입이 아니다
const LOGIN_HOST = /(^|\.)(supabase\.co|accounts\.google\.com|kauth\.kakao\.com|accounts\.kakao\.com|logins\.daum\.net)$/
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

export function detectSource({ search, referrer, host, userAgent, installed }) {
  const tagged = new URLSearchParams(search).get('utm_source')?.trim().toLowerCase()
  if (tagged && /^[a-z0-9가-힣._-]{1,60}$/.test(tagged)) return tagged
  let from = ''
  try { from = new URL(referrer).hostname.replace(/^www\./, '') } catch { /* 이전 주소 없음 */ }
  if (from && from !== host.replace(/^www\./, '') && !LOGIN_HOST.test(from)) return from.slice(0, 60)
  return IN_APP.find(([re]) => re.test(userAgent))?.[1] ?? (installed ? 'installed' : 'direct')
}

const deviceType = () => {
  if (!window.matchMedia('(pointer: coarse)').matches) return 'desktop'
  return Math.min(window.screen.width, window.screen.height) >= 600 ? 'tablet' : 'mobile'
}

/** 한국 시간대의 기기인지. 여행 준비 중인지 한국에 와 있는지 어림하는 데 쓴다. 일본은 시차가 없어 이름으로 견준다 */
export const onKoreaTime = () => ['Asia/Seoul', 'ROK'].includes(Intl.DateTimeFormat().resolvedOptions().timeZone)

export const canRecord = () =>
  Boolean(USAGE_HOST) &&
  [USAGE_HOST, `www.${USAGE_HOST}`].includes(window.location.hostname) &&
  !navigator.webdriver &&
  !/bot|crawl|spider|lighthouse|headless/i.test(navigator.userAgent)

/**
 * 기록을 시작한다. 멈추는 함수를 돌려준다.
 * @param {{ router: object, who: { member: boolean, admin: boolean } }} options who는 로그인이 바뀌면 값이 바뀐다
 */
export function startUsage({ router, who }) {
  if (!canRecord()) {
    live = { action() {}, reason() {} }
    early = []
    return () => {}
  }

  // 처음 들어온 주소와 이전 사이트는 이 페이지를 연 방문에만 쓴다
  let source = detectSource({
    search: window.location.search, referrer: document.referrer, host: window.location.hostname,
    userAgent: navigator.userAgent, installed: isInstalled(),
  })
  let screen = null
  let path = null
  let since = Date.now()
  let lastInput = Date.now()
  let viewTimer
  let screens = {}          // 아직 보내지 않은 { 화면: { views, ms } }
  let stores = new Set()    // 아직 보내지 않은 가게
  const seenStores = new Set()
  let actions = {}          // { 행동: 횟수 }
  let reasons = []

  const skip = () => who.admin || isUsageOff() || !usageStarted()
  const reset = () => { screens = {}; stores = new Set(); actions = {}; reasons = [] }
  const add = (name, views, ms) => {
    screens[name] ??= { views: 0, ms: 0 }
    screens[name].views += views
    screens[name].ms += ms
  }
  const read = () => {
    try { return JSON.parse(localStorage.getItem(ID_KEY)) } catch { return null }
  }
  const expired = () => !(Date.now() - (read()?.at ?? 0) < VISIT_GAP_MS)

  /** 지금 방문의 번호. 오래 쉬었으면 새 방문을 만든다 */
  const currentVisit = () => {
    const saved = read()
    let visit = saved
    if (!saved?.visit || expired()) {
      visit = { visitor: saved?.visitor ?? crypto.randomUUID(), visit: crypto.randomUUID(), source }
      source = isInstalled() ? 'installed' : 'direct'
    }
    visit.at = Date.now()
    localStorage.setItem(ID_KEY, JSON.stringify(visit))
    return visit
  }

  /** 마지막으로 센 뒤 실제로 쓴 시간을 지금 화면에 더한다 */
  const settle = (visible = document.visibilityState === 'visible') => {
    const now = Date.now()
    const used = Math.min(now, lastInput + IDLE_MS) - since
    if (screen && used > 0 && visible) add(screen, 0, used)
    since = now
  }

  const send = () => {
    settle()
    if (skip()) return reset()
    const list = Object.entries(screens)
      .map(([name, { views, ms }]) => ({ screen: name, views, seconds: Math.round(ms / 1000) }))
      .filter((s) => s.views || s.seconds)
    if (!list.length && !Object.keys(actions).length && !reasons.length) return
    const [sentScreens, sentStores, sentActions, sentReasons] = [screens, stores, actions, reasons]
    reset()
    let visit
    try { visit = currentVisit() } catch { return }
    // 로그인 정보가 붙지 않게 Supabase 라이브러리를 쓰지 않는다. keepalive는 화면을 닫아도 끝까지 보낸다
    fetch(`${SUPABASE_URL}/rest/v1/rpc/record_usage`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({
        p_visit: visit.visit, p_visitor: visit.visitor, p_source: visit.source, p_device: deviceType(),
        p_installed: isInstalled(), p_member: who.member, p_screens: list, p_stores: [...sentStores],
        p_actions: Object.entries(sentActions).map(([action, uses]) => ({ action, uses })), p_reasons: sentReasons,
        p_lang: chosenLanguage(), p_korea_time: onKoreaTime(),
      }),
    }).catch(() => {
      // 인터넷이 끊겼으면 다음에 함께 보낸다
      Object.entries(sentScreens).forEach(([name, s]) => add(name, s.views, s.ms))
      sentStores.forEach((id) => stores.add(id))
      Object.entries(sentActions).forEach(([name, uses]) => { actions[name] = (actions[name] ?? 0) + uses })
      reasons.unshift(...sentReasons)
    })
  }

  const enter = (pathname) => {
    settle()
    clearTimeout(viewTimer)
    path = pathname
    const [first, id] = pathname.split('/').slice(1)
    screen = SCREENS[first] ?? null
    if (!screen) return
    const name = screen
    viewTimer = setTimeout(() => {
      add(name, 1, 0)
      if (name === 'detail' && /^\d{1,15}$/.test(id) && !seenStores.has(id)) {
        seenStores.add(id)
        stores.add(Number(id))
      }
      send()
    }, SETTLE_VIEW_MS)
  }

  const onInput = () => {
    if (Date.now() - lastInput < 1000) return
    settle()
    lastInput = Date.now()
    if (expired() && !isUsageOff()) enter(path) // 켜 둔 채 오래 쉬었다가 다시 쓰면 새 방문
  }
  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      since = lastInput = Date.now()
      if (expired()) enter(path)
    } else {
      settle(true) // 숨겨지기 직전까지 쓴 시간
      send()
    }
  }

  const unsubscribe = router.subscribe(({ location }) => {
    if (location.pathname !== path) enter(location.pathname)
  })
  const timer = setInterval(send, SEND_EVERY_MS)
  INPUTS.forEach((type) => window.addEventListener(type, onInput, { capture: true, passive: true }))
  document.addEventListener('visibilitychange', onVisibility)
  enter(router.state.location.pathname)

  live = {
    action(name) { actions[name] = (actions[name] ?? 0) + 1 },
    reason(kind, reason) {
      if (!reasons.some((r) => r.kind === kind && r.reason === reason)) reasons.push({ kind, reason })
    },
  }
  early.splice(0).forEach(([type, ...args]) => live[type](...args))

  return () => {
    live = null
    unsubscribe()
    clearInterval(timer)
    clearTimeout(viewTimer)
    INPUTS.forEach((type) => window.removeEventListener(type, onInput, { capture: true }))
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
