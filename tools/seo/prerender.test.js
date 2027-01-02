import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createPrerenderPages, createSitemap, renderPage } from './prerender.js'
import { NAVIGATION_DENYLIST } from '../../src/core/security/navigationDenylist.js'
import { FEATURED_GUIDES } from '../../src/domains/guide/featured.js'
import { GUIDE_ARTICLES, GUIDE_BY_SLUG } from '../../src/domains/guide/guideData.js'
import { createTermsContent } from '../../src/shared/legal/termsContent.data.js'

test('SEO pages include server-readable metadata, source details, and the complete overseas restaurant list', () => {
  const pages = createPrerenderPages()
  const byPath = new Map(pages.map((page) => [page.path, page]))
  assert.match(byPath.get('/privacy').html, /Google LLC/)
  assert.match(byPath.get('/privacy').html, /adssettings\.google\.com/)
  assert.match(byPath.get('/intro').html, /식품의약품안전처/)
  assert.match(byPath.get('/abroad').html, /Jungsik/)
  assert.match(byPath.get('/abroad').html, /NAE:UM/)
  assert.match(byPath.get('/terms').html, /바른인증식당 서비스 이용약관/)
})

test('prerendered help page keeps the public contact email link', () => {
  const page = createPrerenderPages().find(({ path }) => path === '/help')
  assert.match(page.html, /이메일: <a href="mailto:leehyobum12@gmail\.com">leehyobum12@gmail\.com<\/a>/)
})

test('legal document data contains current main retention, effective date, hosting, ads, and shop terms', () => {
  const docs = createTermsContent({
    ON_CLOUDFLARE: true,
    SPONSOR_ENABLED: true,
    SPONSOR_START: '2027-01-01',
    SHOP_ENABLED: true,
    SHOP_START: '2027-01-01',
  })
  const privacy = docs.PRIVACY_DOC.sections.flatMap(({ paragraphs = [] }) => paragraphs).join('\n')
  const consent = docs.MEMBER_CONSENT_DOC.sections.flatMap(({ paragraphs = [] }) => paragraphs).join('\n')
  const health = docs.HEALTH_CONSENT_DOC.rows.map(([, value]) => value).join('\n')

  assert.match(privacy, /2027년 1월 1일부터 적용됩니다\. \(이전 시행일: 2026년 12월 30일\)/)
  assert.match(privacy, /Supabase의 서울 서버에 두고 7일이 지나면 지웁니다/)
  assert.match(privacy, /회사가 관리하는 PC에 따로 백업/)
  assert.match(privacy, /Google LLC의 애드센스 광고가 나옵니다/)
  assert.match(privacy, /회원에게 보이는 쿠팡 상품/)
  assert.match(consent, /암호화한 백업에서는 그 뒤 7일이 지나면 지웁니다/)
  assert.match(health, /암호화한 백업에서는 7일이 지나면 지움/)
  assert.match(privacy, /Cloudflare, Inc. — 위탁 업무: 웹 서비스 호스팅/)
})

test('sitemap contains only the phase-one SEO route set and guide article slugs', () => {
  const pages = createPrerenderPages()
  const sitemap = createSitemap(pages)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/certified-restaurants-comparison/)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/food-hygiene-grade-guide/)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/safe-restaurant-criteria/)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/baeknyeon-local-restaurant-guide/)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/sodium-daily-limit-dining-guide/)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/low-sodium-restaurant-tips/)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/dining-avoid-tags-guide/)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/family-dining-checklist/)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/public-data-restaurant-verification/)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/overseas-korean-restaurant-guide/)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/korean-restaurant-ordering-tips/)
  assert.match(sitemap, /https:\/\/bareun-restaurant\.shop\/guide\/owner-certification-hygiene-guide/)
  for (const excluded of ['/r/', '/today', '/pick/', '/menu', '/local', '/order', '/onboarding']) {
    assert.equal(sitemap.includes(`bareun-restaurant.shop${excluded}`), false, `${excluded} must not be indexed in phase one`)
  }
  assert.equal(pages.some(({ path }) => /^\/r\/[^/]+/.test(path)), false)
  assert.equal(GUIDE_ARTICLES.length, 12)
  assert.equal(pages.length, 19)
})

test('all related guide links resolve to a router path or a published guide', () => {
  const router = readFileSync(new URL('../../src/app/router.jsx', import.meta.url), 'utf8')
  const routes = new Set([...router.matchAll(/\bpath:\s*'([^']+)'/g)].map(([, path]) => path))

  for (const article of GUIDE_ARTICLES) {
    for (const { to } of article.relatedLinks ?? []) {
      if (to.startsWith('/guide/')) {
        assert.equal(routes.has('/guide/:slug'), true, `router must declare /guide/:slug for ${to}`)
        assert.ok(GUIDE_BY_SLUG[to.slice('/guide/'.length)], `guide link must be published: ${to}`)
      } else {
        assert.ok(routes.has(to), `related link must match a router path: ${to}`)
      }
    }
  }
})

test('every guide cites official sources, and the first screen links to published guides', () => {
  const official = /(^|\.)(go\.kr|gov\.kr|korea\.kr|who\.int)$/
  const pages = new Map(createPrerenderPages().map((page) => [page.path, page.html]))
  for (const { slug, sources } of GUIDE_ARTICLES) {
    assert.ok(sources?.length, `${slug} must cite a source`)
    for (const { label, url } of sources) {
      assert.ok(label && url.startsWith('https://') && official.test(new URL(url).hostname), `${slug}: ${url}`)
      assert.ok(pages.get(`/guide/${slug}`).includes(`href="${url.replaceAll('&', '&amp;')}"`), `${slug} must show ${url}`)
    }
  }
  for (const { slug } of FEATURED_GUIDES) {
    assert.ok(GUIDE_BY_SLUG[slug], `featured guide must be published: ${slug}`)
    for (const path of ['/', '/intro']) assert.ok(pages.get(path).includes(`href="/guide/${slug}"`), `${path} must link to ${slug}`)
  }
})

test('guide prerender renders paragraphs, bullets, tables, and related links semantically', () => {
  const page = createPrerenderPages().find(({ path }) => path === '/guide/food-hygiene-grade-guide')
  assert.match(page.html, /<p>식품안심업소 지정 평가와 신청 접수/)
  assert.match(page.html, /<ul><li>원재료 관리:/)
  assert.match(page.html, /<nav aria-label="관련 가이드">/)
  assert.match(page.html, /<a href="\/guide\/certified-restaurants-comparison">/)

  const comparisonPage = createPrerenderPages().find(({ path }) => path === '/guide/certified-restaurants-comparison')
  assert.match(comparisonPage.html, /<table><thead><tr><th scope="col">인증 명칭<\/th>/)
  assert.match(comparisonPage.html, /<td>안심식당<\/td>/)
})

test('generated document has unique page metadata, canonical URL, and crawlable body', () => {
  const page = createPrerenderPages().find(({ path }) => path === '/privacy')
  const shell = '<html><head><title>old title</title><meta name="description" content="old description"></head><body><div id="root"><div>boot</div></div><noscript>enable js</noscript><script type="module" src="/src/main.jsx"></script></body></html>'
  const html = renderPage(shell, page)
  assert.match(html, /<title>개인정보처리방침 — 바른인증식당<\/title>/)
  assert.match(html, /<meta name="description" content="바른인증식당의 개인정보/)
  assert.match(html, /<link rel="canonical" href="https:\/\/bareun-restaurant\.shop\/privacy">/)
  assert.match(html, /<main class="seo-document">/)
  assert.match(html, /<footer class="seo-footer">/)
  assert.equal((html.match(/name="description"/g) ?? []).length, 1)
})

test('service worker skips static SEO documents and crawler files', () => {
  for (const path of ['/ads.txt', '/robots.txt', '/sitemap.xml', '/sponsor-check', '/privacy', '/terms', '/guide', '/guide/sample']) {
    assert.equal(NAVIGATION_DENYLIST.some((pattern) => pattern.test(path)), true, path)
  }
})
