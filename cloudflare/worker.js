// cloudflare/worker.js — Cloudflare에서 앱을 보내는 곳. vercel.json과 middleware.js가 하던 일을 한다.
// dist/assets의 파일은 여기를 거치지 않고 바로 나간다(wrangler.jsonc). 그래서 무료 요청 횟수를 쓰지 않는다.
import { guestPage } from '../src/core/security/guestPage.js'
import { storePreview } from '../src/core/share/storePreview.js'
import { headersFor, isBlockedBot } from './rules.js'

/** 없으면 index.html 대신 404를 보내야 하는 파일 */
const REAL_FILE = /^\/(sw|registerSW)\.js$/

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const isTest = url.hostname.endsWith('.workers.dev')

    if (isBlockedBot(url.pathname, request.headers.get('user-agent') ?? '')) {
      return new Response('Forbidden', { status: 403 })
    }
    // 주소를 하나로 모은다. www로 열면 로그인과 저장한 식당이 따로 논다
    const isWww = url.hostname.startsWith('www.')
    if (isWww || (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname))) {
      url.protocol = 'https:'
      if (isWww) url.hostname = url.hostname.slice(4)
      return Response.redirect(url.href, 308)
    }

    const load = (path) => env.ASSETS.fetch(new Request(new URL(path, url), request))
    // index.html도 파일로 본다. 서비스 워커가 저장해 두고 일회용 번호를 직접 넣으므로 번호가 없는 원본이어야 한다
    const isFile = url.pathname.includes('.')

    const preview = await storePreview(request, load)
    let res = preview ?? (isFile ? null : await guestPage(request, async () => {
      const home = await env.ASSETS.fetch(new URL('/', url))
      if (!home.ok) throw new Error(`index.html ${home.status}`)
      return home.text()
    }))
    const isGuestPage = Boolean(res) && !preview
    if (!res && isFile) res = await load(url.pathname === '/index.html' ? '/' : url.pathname)
    if (!res || (res.status === 404 && !REAL_FILE.test(url.pathname))) res = await load('/')

    const out = new Response(res.body, res)
    for (const { key, value } of headersFor(url.pathname)) {
      if (!(isGuestPage && key === 'Content-Security-Policy')) out.headers.set(key, value)
    }
    // 시험 주소가 검색에 나와 운영 사이트와 겹치지 않게 한다
    if (isTest) out.headers.set('X-Robots-Tag', 'noindex')
    return out
  },
}
