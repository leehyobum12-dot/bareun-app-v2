// middleware.js — 비회원이 처음 열 때 구글 광고용 보안 정책으로 화면을 보낸다 (Vercel Routing Middleware)
//
// 지금은 시험 주소(/sponsor-check)에서만 실행되어 다른 화면에 영향이 없다.
// 광고를 켤 때 matcher를 아래 값으로 바꾼다. 점이 든 주소(파일)와 assets를 뺀 모든 화면이다.
//   matcher: ['/((?!assets/|.*\\.).*)']
import { MEMBER_COOKIE, isLoginReturn, sponsorPage, sponsorStarted } from './src/core/security/sponsorPage.js'

export const config = { matcher: ['/sponsor-check'] }

const isMember = (request) =>
  (request.headers.get('cookie') ?? '').split(';').some((c) => c.trim().startsWith(`${MEMBER_COOKIE}=`))

// 배포마다 새로 시작하므로 한 번 읽은 index.html을 계속 써도 된다
let page = null
async function loadPage(request) {
  const res = await fetch(new URL('/index.html', request.url))
  if (!res.ok) throw new Error(`index.html ${res.status}`)
  return res.text()
}

/** 아무것도 돌려주지 않으면 평소처럼 저장된 화면과 vercel.json의 정책이 나간다 */
export default async function middleware(request) {
  if (request.method !== 'GET' || isMember(request) || isLoginReturn(request.url)) return
  try {
    page ??= await loadPage(request)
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
    console.error('[middleware] 광고용 화면을 만들지 못해 평소 화면을 보냅니다.', error)
  }
}
