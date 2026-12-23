// core/security/sponsorPage.js — 구글 광고가 나오는 화면(비회원)에만 쓰는 보안 정책
//
// 평소에는 vercel.json의 엄격한 정책을 쓴다. 구글 애드센스는 주소 허용 목록을 지원하지 않고, 열 때마다 바뀌는
// 일회용 번호(nonce)로 허락한 코드와 그 코드가 부른 코드만 실행하는 방식을 요구한다.
// https://support.google.com/adsense/answer/16283098
// 이 정책은 그림과 연결의 주소를 좁히지 못하므로, 로그인 정보와 건강 정보가 있는 회원 화면에는 쓰지 않는다.
//
// 처음 방문은 middleware.js가, 다시 방문하면 서비스 워커(sw.js)가 이 파일로 화면을 만든다.
// 두 곳 모두 브라우저 화면이 아니므로 window나 @ 경로를 쓰지 않는다.

/** 회원인지만 알리는 쿠키. 누구인지는 담지 않는다 */
export const MEMBER_COOKIE = 'member'

/** 광고를 시작하는 날(한국 시간)이 되었는지 */
export const sponsorStarted = (day) => Boolean(day) && Date.now() >= Date.parse(`${day}T00:00:00+09:00`)

/** 로그인하고 돌아온 주소. 곧 회원 화면이 되므로 엄격한 정책을 쓴다 */
export const isLoginReturn = (url) => /[?&](code|error)=/.test(new URL(url).search)

const policy = (nonce) => [
  "default-src 'self'",
  // strict-dynamic을 아는 브라우저는 unsafe-inline과 https:를 무시한다. 옛 브라우저를 위한 값이다
  `script-src 'nonce-${nonce}' 'strict-dynamic' 'unsafe-inline' 'unsafe-eval' https: http:`,
  "worker-src 'self'",
  "style-src 'self' 'unsafe-inline' https:",
  "font-src 'self' data: https:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' https: wss://zggkajpndvzhqfyvhuwo.supabase.co",
  'frame-src https:',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

/**
 * 빌드한 index.html에 일회용 번호를 넣는다.
 * csp-nonce 표시는 Vite가 나눠 둔 파일을 미리 부를 때와 sponsor.js가 읽는다.
 */
export function sponsorPage(html) {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
  return {
    policy: policy(nonce),
    html: html
      .replace(/<script(?=[\s>])/g, `<script nonce="${nonce}"`)
      .replace(/<link(?=[^>]*rel="modulepreload")/g, `<link nonce="${nonce}"`)
      .replace('<head>', `<head>\n    <meta property="csp-nonce" nonce="${nonce}" />`),
  }
}
