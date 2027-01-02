// cloudflare/worker.js — Cloudflare에서 앱을 보내는 곳. vercel.json과 middleware.js가 하던 일을 한다.
// dist/assets의 파일은 여기를 거치지 않고 바로 나간다(wrangler.jsonc). 그래서 무료 요청 횟수를 쓰지 않는다.
import { guestPage } from '../src/core/security/guestPage.js'
import { storePreview } from '../src/core/share/storePreview.js'
import { headersFor, isBlockedBot } from './rules.js'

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
    // The app shell is cached by the service worker and must remain nonce-free at rest.
    const isFile = url.pathname.includes('.')

    const preview = await storePreview(request, load)
    if (preview) return withHeaders(preview, url.pathname, isTest)

    if (isFile) {
      const filePath = url.pathname === '/index.html' ? '/' : url.pathname
      const file = await load(filePath)
      if (file.status === 404) return new Response(null, { status: 404 })
      return withHeaders(file, url.pathname, isTest)
    }

    // 가이드와 약관처럼 미리 만든 문서. 첫 화면('/')은 아래에서 보낸다
    const folder = url.pathname.replace(/\/+$/, '')
    const prerendered = folder ? await env.ASSETS.fetch(documentRequest(`${folder}/`, request)) : null
    if (prerendered?.ok) {
      const html = await prerendered.text()
      const secured = await guestPage(request, async () => html, html)
      return withHeaders(secured ?? new Response(html, prerendered), url.pathname, isTest, Boolean(secured))
    }

    const res = await guestPage(request, async () => {
      const home = await env.ASSETS.fetch(new URL('/', url))
      if (!home.ok) throw new Error(`index.html ${home.status}`)
      return home.text()
    })
    if (res) return withHeaders(res, url.pathname, isTest, true)

    const shell = await load('/')
    if (shell.status === 404) return new Response(null, { status: 404 })
    return withHeaders(shell, url.pathname, isTest)
  },
}

/**
 * 폴더 안의 index.html을 달라는 요청. '/guide/index.html'로 부르면 Cloudflare가 파일 대신 307로 답하므로 '/guide/'로 부른다.
 * 바뀌었는지만 묻는 머리말을 넘기면 304가 와서 문서가 없는 것으로 보이므로 뺀다
 */
function documentRequest(path, request) {
  const copy = new Request(new URL(path, request.url), request)
  copy.headers.delete('if-none-match')
  copy.headers.delete('if-modified-since')
  return copy
}

function withHeaders(response, path, isTest, hasGuestPolicy = false) {
  const out = new Response(response.body, response)
  for (const { key, value } of headersFor(path)) {
    if (!(hasGuestPolicy && key === 'Content-Security-Policy')) out.headers.set(key, value)
  }
  if (isTest) out.headers.set('X-Robots-Tag', 'noindex')
  return out
}
