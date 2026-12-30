// src/sw.js
/// <reference lib="webworker" />
//
// [v3.2 CTO 리팩토링] Service Worker
//
// 핵심 변경 사항:
// 1. [보안] Supabase API → NetworkOnly (캐시 완전 제거)
//    - 인증 토큰 포함 응답 캐시 방지
//    - 401 Unauthorized 에러 근본 해결
// 2. [안정성] Quota exceeded 에러 핸들링 추가
//    - 브라우저가 캐시 강제 삭제할 때 gracefully 대응
//
// 출처:
// - Workbox 공식 문서: "Do not cache authenticated API responses"
// - OWASP Mobile Security: Service Worker Cache Security
// - GDPR Article 5: Data minimization principle

import { clientsClaim } from 'workbox-core'
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { CacheFirst, NetworkOnly } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'
import { MEMBER_COOKIE, isLoginReturn, sponsorPage, sponsorStarted } from './core/security/sponsorPage.js'
import { NAVIGATION_DENYLIST } from './core/security/navigationDenylist.js'

/**
 * [v3.2.1] 레거시 캐시 정리 (마이그레이션)
 * 
 * 이전 버전에서 생성된 캐시 중 더 이상 사용하지 않는 것들을 자동 삭제
 * - supabase-cache: v3.2에서 NetworkOnly로 변경되어 더 이상 불필요
 * - 기타 레거시 캐시 이름 패턴 추가 가능
 */
const LEGACY_CACHES = [
  'supabase-cache',
  'bareun-app-shell-v1',
  'bareun-static-v1',
  'osm-tiles',
  'leaflet-cdn',
  'daum-postcode',
  'cdn-fonts', // 글꼴을 jsDelivr에서 받던 때
]

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => LEGACY_CACHES.includes(key))
          .map((key) => {
            console.log('[sw] 레거시 캐시 삭제:', key)
            return caches.delete(key)
          })
      )
    })
  )
})

/*
 * [임시] 스스로 새로고침하는 기능(freshVersion.js)이 없는 옛 버전이 저장된 기기를 한 번만 강제로 갱신한다.
 * 그 기기에 열려 있는 화면은 옛 코드라 서비스 워커가 직접 다시 열어 줘야 한다.
 * 표시용 캐시(SELF_UPDATE)가 있으면 이미 새 방식으로 갱신되는 기기이므로 건드리지 않는다.
 * 내용을 입력하는 화면과 로그인하고 돌아오는 중인 화면은 그대로 두고, 다음에 열 때 바뀐다.
 */
const SELF_UPDATE = 'self-update-v1'
const SAFE_TO_RELOAD = /^\/(login|r\/[^/]+)?$/ // 홈, 상세, 로그인
let forceOnce = false

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.has(SELF_UPDATE).then((known) => {
      forceOnce = Boolean(self.registration.active) && !known // 처음 설치하는 기기는 제외
      return caches.open(SELF_UPDATE)
    })
  )
})

self.addEventListener('activate', (event) => {
  if (!forceOnce) return
  event.waitUntil(
    self.clients.claim().then(() => self.clients.matchAll({ type: 'window' })).then((list) => {
      for (const client of list) {
        const url = new URL(client.url)
        if (!SAFE_TO_RELOAD.test(url.pathname) || url.searchParams.has('code')) continue
        client.navigate(client.url).catch(() => {}) // 기다리면 활성화가 끝나지 않으므로 기다리지 않는다
      }
    })
  )
})

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()

// ─────────────────────────────────────────────
// 1. 빌드 자산 precache (App Shell)
// ─────────────────────────────────────────────
// 첫 화면(/)도 아래 내비게이션 규칙이 맡게 한다. 켜 두면 여기서 먼저 답해 보안 정책을 고르지 못한다
precacheAndRoute(self.__WB_MANIFEST, { directoryIndex: null })

// SPA 내비게이션 폴백
// 비회원에게는 구글 광고용 보안 정책으로 바꿔서 준다. 회원인지 알 수 없으면 엄격한 정책을 그대로 쓴다
const { VITE_SPONSOR_CLIENT, VITE_SPONSOR_SLOT_LIST, VITE_SPONSOR_SLOT_DETAIL, VITE_SPONSOR_START } = import.meta.env
const SPONSOR_START = VITE_SPONSOR_CLIENT && VITE_SPONSOR_SLOT_LIST && VITE_SPONSOR_SLOT_DETAIL ? VITE_SPONSOR_START : ''

async function isGuest() {
  try {
    return (await self.cookieStore.get(MEMBER_COOKIE)) === null
  } catch {
    return false // cookieStore가 없는 옛 브라우저
  }
}

async function forGuest(res) {
  const { html, policy } = sponsorPage(await res.text())
  const headers = new Headers(res.headers)
  headers.set('Content-Security-Policy', policy)
  headers.delete('Content-Encoding') // 이미 풀린 내용이고 길이도 달라졌다
  headers.delete('Content-Length')
  return new Response(html, { headers })
}

try {
  const page = createHandlerBoundToURL('index.html')
  registerRoute(new NavigationRoute(async (options) => {
    const res = await page(options) // options.request를 index.html로 바꾸므로 주소는 options.url로 본다
    if (!sponsorStarted(SPONSOR_START) || isLoginReturn(options.url) || !(await isGuest())) return res
    return forGuest(res)
  }, { denylist: NAVIGATION_DENYLIST }))
} catch (e) {
  console.warn('[sw] NavigationRoute 스킵 (dev):', e.message)
}

// ─────────────────────────────────────────────
// 2. [보안] Supabase API — NetworkOnly (캐시 금지)
// ─────────────────────────────────────────────
/**
 * Supabase 모든 엔드포인트는 절대 캐시하지 않음
 *
 * 대상:
 * - /rest/v1/* (PostgREST)
 * - /auth/v1/* (GoTrue)
 * - /functions/v1/* (Edge Functions)
 * - /storage/v1/* (Storage - Signed URL 포함)
 * - /realtime/v1/* (WebSocket)
 *
 * 근거:
 * - Authorization 헤더 포함 응답 캐시 방지
 * - RLS 정책 기반 동적 데이터는 항상 최신 상태 유지 필요
 * - GDPR Article 5 (Data minimization): 불필요한 사용자 데이터 저장 금지
 */
registerRoute(
  ({ url }) => url.hostname.endsWith('.supabase.co'),
  new NetworkOnly()
)

// ─────────────────────────────────────────────
// 3. 지도 자료·주소 검색 스크립트는 여기서 캐시하지 않는다
// ─────────────────────────────────────────────
// - 홈 지도 자료(/assets/map)는 1년 동안 바뀌지 않는 파일이라 브라우저 기본 캐시로 충분하다
// - 사장님 화면의 OSM 타일은 서버가 정한 캐시 기간을 지켜야 해서 브라우저 기본 캐시에 맡긴다
// - 다음 주소 검색 스크립트는 오래된 것을 붙들고 있으면 주소 검색이 깨질 수 있다
// 예전 버전이 만든 저장소는 아래 LEGACY_CACHES로 지운다

// 언어 자료: 고른 언어만 받고, 한 번 받으면 연결이 없어도 그 언어로 열린다. 파일 이름에 내용 표시가 있어 낡지 않는다
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/lang/'),
  new CacheFirst({
    cacheName: 'languages',
    plugins: [
      // 지워진 파일 대신 온 첫 화면(HTML)을 저장하지 않는다
      { cacheWillUpdate: async ({ response }) => (response.ok && response.headers.get('Content-Type')?.includes('javascript') ? response : null) },
      new ExpirationPlugin({ maxEntries: 12, purgeOnQuotaError: true }),
    ],
  })
)

// ─────────────────────────────────────────────
// 6. 글꼴 — 우리 사이트의 Pretendard. 한 번 받으면 연결이 없어도 쓴다
// ─────────────────────────────────────────────
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/fonts/'),
  new CacheFirst({
    cacheName: 'fonts',
    plugins: [
      // 지워진 파일 대신 온 첫 화면(HTML)을 저장하지 않는다
      { cacheWillUpdate: async ({ response }) => (response.ok && !response.headers.get('Content-Type')?.includes('html') ? response : null) },
      new ExpirationPlugin({
        maxEntries: 120, // Pretendard는 글자 묶음별로 90여 개 파일로 나뉘어 있다
        purgeOnQuotaError: true,
      }),
    ],
  })
)

// ─────────────────────────────────────────────
// 7. [안정성] Quota exceeded 에러 글로벌 핸들링
// ─────────────────────────────────────────────
/**
 * 모바일 브라우저가 Storage Quota 초과 시 강제로 캐시 삭제할 수 있음
 * 이 경우 사용자에게 경고하지 않고 gracefully 복구
 *
 * 출처:
 * - web.dev: "Storage for the Web"
 * - Chrome Developers: "Quota Management"
 */
self.addEventListener('error', (event) => {
  if (event.message?.includes('Quota') || event.message?.includes('quota')) {
    console.warn('[sw] Quota 경고 감지, 캐시 자동 정리:', event.message)
    // Workbox의 purgeOnQuotaError가 자동으로 처리하므로 추가 작업 불필요
  }
})

// ─────────────────────────────────────────────
// 8. Web Push 수신 (Capacitor 대응은 Phase C)
// ─────────────────────────────────────────────
self.addEventListener('push', (event) => {
  if (!event.data) return

  let payload
  try {
    payload = event.data.json()
  } catch {
    payload = { title: '알림', body: event.data.text() }
  }

  const { title, body, deeplink } = payload

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',  // Android용 배지
      data: { deeplink },
      tag: deeplink || 'default',  // 동일 알림 중복 방지
      renotify: true,
    })
  )
})

// 알림 클릭 → 딥링크로 이동
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const deeplink = event.notification.data?.deeplink ?? '/'

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((list) => {
        // 이미 열려있는 창이 있으면 포커스 + 이동, 없거나 이동할 수 없으면 새 창
        const client = list.find((c) => 'focus' in c)
        if (!client) return self.clients.openWindow(deeplink)
        return client
          .focus()
          .then((focused) => focused.navigate(deeplink))
          .catch(() => self.clients.openWindow(deeplink))
      })
  )
})

// ─────────────────────────────────────────────
// 9. [디버깅] 캐시 상태 모니터링 (개발 환경만)
// ─────────────────────────────────────────────
if (import.meta.env?.DEV) {
  self.addEventListener('message', (event) => {
    if (event.data?.type === 'GET_CACHE_STATUS') {
      caches.keys().then(async (keys) => {
        const status = {}
        for (const key of keys) {
          const cache = await caches.open(key)
          const requests = await cache.keys()
          status[key] = requests.length
        }
        event.ports[0].postMessage({ status })
      })
    }
  })
}