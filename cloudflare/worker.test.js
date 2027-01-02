// Cloudflare가 주소마다 무엇을 보내는지 확인한다. 실행: node --test cloudflare/worker.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import worker from './worker.js'

const FILES = {
  '/': '<head></head>앱',
  '/sw.js': 'sw',
  '/robots.txt': 'robots',
  '/sitemap.xml': '<urlset>site map</urlset>',
  '/guide/sodium/index.html': '<head></head>나트륨 가이드 본문',
  '/intro/index.html': '<!doctype html><html><head><meta name="sponsor-start" content="2020-01-01"></head><body><main>소개 본문</main></body></html>',
}
// Cloudflare가 dist의 파일을 찾는 방식을 흉내 낸다(html_handling 기본값 auto-trailing-slash).
// 폴더의 index.html은 '/intro/'로 불러야 200이고, '/intro'나 '/intro/index.html'에는 파일이 있어도 307로 답한다
const env = {
  ASSETS: {
    fetch: async (request) => {
      const { pathname } = new URL(request.url ?? request)
      const moved = (location) => new Response(null, { status: 307, headers: { location } })
      if (pathname.endsWith('/index.html')) return moved(pathname.slice(0, -'index.html'.length))
      if (`${pathname}/index.html` in FILES) return moved(`${pathname}/`)
      const file = pathname in FILES ? pathname : `${pathname}index.html`
      if (!(file in FILES)) return new Response(null, { status: 404 })
      const etag = `"${file}"`
      if (request.headers?.get('if-none-match') === etag) return new Response(null, { status: 304, headers: { etag } })
      return new Response(FILES[file], { headers: { etag } })
    },
  },
}
const get = (url, agent = 'Mozilla/5.0') => worker.fetch(new Request(url, { headers: { 'user-agent': agent } }), env)
const HOME = 'https://bareun-restaurant.shop'

test('www와 http는 한 번에 https 대표 주소로 보낸다', async () => {
  for (const from of ['https://www.bareun-restaurant.shop', 'http://www.bareun-restaurant.shop', 'http://bareun-restaurant.shop']) {
    const res = await get(`${from}/login?code=1`)
    assert.equal(res.status, 308)
    assert.equal(res.headers.get('location'), `${HOME}/login?code=1`)
  }
})

test('화면 주소는 앱을, 없는 서비스 워커는 404를 보낸다', async () => {
  assert.equal(await (await get(`${HOME}/store/1`)).text(), FILES['/'])
  assert.equal(await (await get(`${HOME}/sw.js`)).text(), 'sw')
  assert.equal((await get(`${HOME}/registerSW.js`)).status, 404)
})

test('보안 헤더를 붙이고, 시험 주소만 검색에서 뺀다', async () => {
  const res = await get(`${HOME}/`)
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/)
  assert.match(res.headers.get('strict-transport-security'), /max-age/)
  assert.equal(res.headers.get('x-robots-tag'), null)
  assert.equal((await get('https://bareun-app-v2.example.workers.dev/')).headers.get('x-robots-tag'), 'noindex')
})

test('수집 봇은 막고 robots.txt와 검색 봇은 연다', async () => {
  assert.equal((await get(`${HOME}/`, 'GPTBot/1.0')).status, 403)
  assert.equal((await get(`${HOME}/robots.txt`, 'GPTBot/1.0')).status, 200)
  assert.equal((await get(`${HOME}/`, 'Googlebot/2.1')).status, 200)
  assert.equal((await get(`${HOME}/sitemap.xml`, 'Googlebot/2.1')).status, 200)
})

test('프리렌더 문서를 우선 제공하고 광고 설정이 켜지면 해당 문서에 nonce와 CSP를 적용한다', async () => {
  const res = await get(`${HOME}/intro`)
  const html = await res.text()
  assert.match(html, /소개 본문/)
  assert.match(html, /<meta property="csp-nonce"/)
  assert.match(res.headers.get('content-security-policy'), /script-src 'nonce-/)
})

test('가이드 주소는 첫 화면이 아니라 그 글의 문서를 보낸다', async () => {
  for (const path of ['/guide/sodium', '/guide/sodium/']) {
    const res = await get(`${HOME}${path}`)
    assert.equal(res.status, 200)
    assert.match(await res.text(), /나트륨 가이드 본문/)
  }
})

test('받아 둔 문서가 그대로인지 묻는 요청에도 첫 화면을 보내지 않는다', async () => {
  const etag = (await get(`${HOME}/guide/sodium`)).headers.get('etag')
  const again = await worker.fetch(new Request(`${HOME}/guide/sodium`, { headers: { 'if-none-match': etag } }), env)
  assert.match(await again.text(), /나트륨 가이드 본문/)
})

test('없는 정적 파일은 앱 셸로 대체하지 않고 404로 응답한다', async () => {
  assert.equal((await get(`${HOME}/missing.txt`)).status, 404)
  assert.equal((await get(`${HOME}/missing.xml`)).status, 404)
})
