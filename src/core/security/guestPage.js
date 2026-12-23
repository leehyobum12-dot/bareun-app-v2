// core/security/guestPage.js — 비회원이 처음 열 때 구글 광고용 보안 정책으로 화면을 보낸다
// Vercel(middleware.js)과 Cloudflare(cloudflare/worker.js)가 함께 쓴다.
import { MEMBER_COOKIE, isLoginReturn, sponsorPage, sponsorStarted } from './sponsorPage.js'

const isMember = (request) =>
  (request.headers.get('cookie') ?? '').split(';').some((c) => c.trim().startsWith(`${MEMBER_COOKIE}=`))

// 배포마다 새로 시작하므로 한 번 읽은 index.html을 계속 써도 된다
let page = null

/** 광고용 화면. 아무것도 돌려주지 않으면 평소 화면과 vercel.json의 정책을 보내면 된다 */
export async function guestPage(request, loadPage) {
  if (request.method !== 'GET' || isMember(request) || isLoginReturn(request.url)) return
  try {
    page ??= await loadPage()
    const start = page.match(/<meta name="sponsor-start" content="([\d-]+)">/)?.[1]
    if (!sponsorStarted(start) && new URL(request.url).pathname !== '/sponsor-check') return
    const { html, policy } = sponsorPage(page)
    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-cache', // 일회용 번호가 든 화면을 여러 사람이 나눠 쓰지 않게
        'Content-Security-Policy': policy,
      },
    })
  } catch (error) {
    console.error('[guestPage] 광고용 화면을 만들지 못해 평소 화면을 보냅니다.', error)
  }
}
