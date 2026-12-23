// core/lib/sponsor.js — 누구에게 어떤 광고를 보여 줄지 정하고, 구글 애드센스를 불러온다
//
// 지키는 원칙
// - 구글 광고는 로그인하지 않은 사람에게만 싣는다. 회원 화면에는 건강 정보와 로그인 토큰이 있어
//   바깥 회사의 코드를 아예 실행하지 않는다. 회원은 앱이 직접 그리는 쿠팡 상품(ShopSlot)을 본다.
// - 회원인지 아닌지만 본다. 건강 정보로 광고를 나누지 않는다.
// - 관심사 맞춤이 아닌 광고(npa)만 요청한다.
// - 앱(Capacitor)과 홈 화면에 설치한 창에는 싣지 않는다. 애드센스는 주소창과 뒤로가기가 있는
//   웹 화면에서만 허용된다. https://support.google.com/adsense/answer/1346295
//
// 파일·클래스 이름에 ad를 쓰지 않는다. 광고 차단기가 앱 화면까지 숨길 수 있다.
import { isWeb } from '@/core/utils/platform'
import { SPONSOR_CLIENT, SPONSOR_ENABLED, SPONSOR_PREVIEW, SPONSOR_START } from '@/core/config/env'
import { SHOP_ENABLED, SHOP_START } from '@/core/config/shop'
import { MEMBER_COOKIE, sponsorStarted } from '@/core/security/sponsorPage'

const SRC = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'

let loading = null

const isInstalledWindow = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true

// 로그인하고 돌아온 주소에는 일회용 로그인 코드가 있다. 광고 코드는 페이지 주소를 읽으므로 이때는 싣지 않는다
const hasLoginCode = () => /[?&#](code|access_token)=/.test(window.location.search + window.location.hash)

// 유럽경제지역·영국·스위스는 광고 쿠키에 먼저 동의를 받아야 한다. 동의 창이 없으므로 그 시간대의 기기에는 싣지 않는다
const needsCookieConsent = () =>
  /^(Europe\/|Arctic\/|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe)|Asia\/(Nicosia|Famagusta))/
    .test(Intl.DateTimeFormat().resolvedOptions().timeZone ?? '')

// 광고용 보안 정책으로 열린 화면에만 있는 일회용 번호. 없으면 브라우저가 구글 코드를 막으므로 자리도 만들지 않는다
const pageNonce = () => document.querySelector('meta[property="csp-nonce"]')?.nonce

const canLoadGoogle = () =>
  SPONSOR_ENABLED && sponsorStarted(SPONSOR_START) && Boolean(pageNonce()) && isWeb && !isInstalledWindow() && !needsCookieConsent() && !hasLoginCode()

/**
 * 이 사람에게 보여 줄 광고. 광고 표시 조건은 여기서만 정한다.
 * 미리보기(?sponsor-test=1)는 빈 자리와 예시 상품만 보여 주고 바깥으로 요청하지 않는다.
 * @returns {'google'|'shop'|null}
 */
export function sponsorFor(user) {
  if (user) return SPONSOR_PREVIEW || (SHOP_ENABLED && sponsorStarted(SHOP_START)) ? 'shop' : null
  return SPONSOR_PREVIEW || canLoadGoogle() ? 'google' : null
}

/**
 * 로그인 여부를 쿠키로 남겨, 다음에 열 때 회원은 엄격한 보안 정책을 받게 한다.
 * @returns {boolean} 지금 화면을 새로 열어야 하는지. 회원인데 광고 코드가 실행됐거나 광고용 정책으로 열린 화면이다
 */
export function markMember(member) {
  if (!isWeb) return false
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${MEMBER_COOKIE}=1; Path=/; SameSite=Lax; Max-Age=${member ? 31536000 : 0}${secure}`
  if (!member) return false
  // 쿠키를 막은 브라우저에서 새로 열기를 되풀이하지 않게, 정말 저장됐을 때만 정책 때문에 새로 연다
  const saved = document.cookie.split('; ').includes(`${MEMBER_COOKIE}=1`)
  return loading !== null || (saved && Boolean(pageNonce()))
}

/** 광고가 화면 가까이 왔을 때 한 번만 불러온다 */
export function loadSponsor() {
  loading ??= new Promise((resolve, reject) => {
    window.adsbygoogle = window.adsbygoogle || []
    window.adsbygoogle.requestNonPersonalizedAds = 1
    const el = document.createElement('script')
    el.src = `${SRC}?client=${SPONSOR_CLIENT}`
    el.async = true
    el.crossOrigin = 'anonymous'
    el.nonce = pageNonce()
    el.onload = resolve
    el.onerror = () => reject(new Error('광고를 불러오지 못했습니다.')) // 광고 차단기, 연결 끊김
    document.head.append(el)
  })
  return loading
}
