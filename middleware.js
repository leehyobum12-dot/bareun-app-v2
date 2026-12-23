// middleware.js — 비회원이 처음 열 때 구글 광고용 보안 정책으로 화면을 보낸다 (Vercel Routing Middleware)
//
// 지금은 시험 주소(/sponsor-check)에서만 실행되어 다른 화면에 영향이 없다.
// 광고를 켤 때 matcher를 아래 값으로 바꾼다. 점이 든 주소(파일)와 assets를 뺀 모든 화면이다.
//   matcher: ['/((?!assets/|.*\\.).*)']
import { guestPage } from './src/core/security/guestPage.js'

export const config = { matcher: ['/sponsor-check'] }

/** 아무것도 돌려주지 않으면 평소처럼 저장된 화면과 vercel.json의 정책이 나간다 */
export default (request) =>
  guestPage(request, async () => {
    const res = await fetch(new URL('/index.html', request.url))
    if (!res.ok) throw new Error(`index.html ${res.status}`)
    return res.text()
  })
