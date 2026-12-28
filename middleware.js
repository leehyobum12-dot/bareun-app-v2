// middleware.js — 비회원이 처음 열 때 구글 광고용 보안 정책으로 화면을 보낸다 (Vercel Routing Middleware)
//
// 광고용 화면은 시험 주소(/sponsor-check)에서만 보낸다. 식당 주소(/r/번호)에서는 링크 미리보기만 바꾼다.
// 광고는 Cloudflare에서만 켜므로(cloudflare/worker.js) 여기의 matcher는 넓히지 않는다.
import { guestPage } from './src/core/security/guestPage.js'
import { storePreview } from './src/core/share/storePreview.js'

export const config = { matcher: ['/sponsor-check', '/r/:id'] }

/** 아무것도 돌려주지 않으면 평소처럼 저장된 화면과 vercel.json의 정책이 나간다 */
export default (request) => {
  const load = (path) => fetch(new URL(path, request.url))
  if (new URL(request.url).pathname.startsWith('/r/')) return storePreview(request, load)
  return guestPage(request, async () => {
    const res = await load('/index.html')
    if (!res.ok) throw new Error(`index.html ${res.status}`)
    return res.text()
  })
}
