import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { createTermsContent } from '../../src/shared/legal/termsContent.data.js'
import { DATA_SOURCES_DOC } from '../../src/shared/legal/dataSources.js'
import { CITIES, KINDS } from '../../src/domains/foreign/lib/abroad.js'
import { FEATURED_GUIDES } from '../../src/domains/guide/featured.js'
import { GUIDE_ARTICLES } from '../../src/domains/guide/guideData.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DIST = resolve(ROOT, 'dist')
const ORIGIN = 'https://bareun-restaurant.shop'

const runtimeEnv = loadEnv('production', ROOT, 'VITE_')
const enabled = (name) => runtimeEnv[`VITE_${name}`] === 'true'
const documents = createTermsContent({
  AI_CHAT_ENABLED: enabled('AI_CHAT_ENABLED'),
  FRIENDS_ENABLED: enabled('FRIENDS'),
  HEALTH_INPUT_ENABLED: enabled('HEALTH_INPUT_ENABLED'),
  HOST_MOVE: runtimeEnv.VITE_HOST_MOVE ?? '',
  ON_CLOUDFLARE: true,
  OWNER_FEED_ENABLED: enabled('OWNER_FEED'),
  OWNER_MARKET_ENABLED: enabled('OWNER_MARKET'),
  OWNER_TALK_ENABLED: enabled('OWNER_TALK'),
  SPONSOR_ENABLED: Boolean(runtimeEnv.VITE_SPONSOR_CLIENT && runtimeEnv.VITE_SPONSOR_SLOT_LIST && runtimeEnv.VITE_SPONSOR_SLOT_DETAIL && runtimeEnv.VITE_SPONSOR_START),
  SPONSOR_START: runtimeEnv.VITE_SPONSOR_START ?? '',
  USAGE_HOST: runtimeEnv.VITE_USAGE_HOST && runtimeEnv.VITE_USAGE_HOST !== 'off' ? runtimeEnv.VITE_USAGE_HOST : '',
  USAGE_START: runtimeEnv.VITE_USAGE_START || '2026-12-30',
  SHOP_ENABLED: false,
  SHOP_START: runtimeEnv.VITE_SHOP_START ?? '',
})

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char])

const footer = `
  <footer class="seo-footer">
    <nav aria-label="사이트 안내">
      <a href="/intro">서비스 소개</a><a href="/guide">가이드</a><a href="/abroad">해외 한식당</a>
      <a href="/privacy">개인정보처리방침</a><a href="/terms">이용약관</a><a href="/help">문의·신고</a>
    </nav>
  </footer>`

// 소개 화면(GuideLinks.jsx)에 보이는 것과 같은 가이드 셋
const featuredGuides = `<section><h2>식당 정보 가이드</h2><ul>${FEATURED_GUIDES.map(({ slug, title, text }) =>
  `<li><a href="/guide/${slug}">${escapeHtml(title)}</a> ${escapeHtml(text)}</li>`,
).join('')}</ul><p><a href="/guide">전체 보기</a></p></section>`

const paragraph = (text) => `<p>${escapeHtml(text)}</p>`
const listMarkup = (items) => items?.length
  ? `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
  : ''
const tableMarkup = (table) => table
  ? `<table><thead><tr>${table.headers.map((header) => `<th scope="col">${escapeHtml(header)}</th>`).join('')}</tr></thead>
    <tbody>${table.rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  : ''
const sectionMarkup = (section, headingTag = 'h2') => `
  <section>${section.heading ? `<${headingTag}>${escapeHtml(section.heading.replace(/^\d+\. /, ''))}</${headingTag}>` : ''}
    ${(section.paragraphs ?? []).map(paragraph).join('')}
    ${listMarkup(section.list)}
    ${listMarkup(section.bullets)}
    ${tableMarkup(section.table)}
  </section>`

function legalBody(doc) {
  return `<header><p>바른인증식당</p><h1>${escapeHtml(doc.title)}</h1></header>${doc.sections.map((section) => sectionMarkup(section)).join('')}`
}

function guideBody(article) {
  return `<nav aria-label="현재 위치"><a href="/">바른인증식당</a> / <a href="/guide">가이드</a> / ${escapeHtml(article.category)}</nav>
    <header><p>${escapeHtml(article.category)}</p><h1>${escapeHtml(article.title)}</h1>${paragraph(article.description)}
      <p><time datetime="${article.publishedAt}">작성 ${article.publishedAt}</time> · <time datetime="${article.updatedAt}">수정 ${article.updatedAt}</time></p>
    </header>
    ${article.sections.map((section) => sectionMarkup(section)).join('')}
    <section><h2>참고한 자료</h2><ul>${article.sources.map(({ label, url }) =>
      `<li><a href="${escapeHtml(url)}">${escapeHtml(label)}</a></li>`,
    ).join('')}</ul></section>
    ${article.relatedLinks?.length ? `<nav aria-label="관련 가이드"><h2>관련 가이드</h2><ul>${article.relatedLinks.map(({ label, to }) =>
      `<li><a href="${escapeHtml(to)}">${escapeHtml(label)}</a></li>`,
    ).join('')}</ul></nav>` : ''}
    <p><a href="/guide">가이드 목록으로</a></p>`
}

function abroadBody() {
  const cities = CITIES.map((city) => `<section><h2>${escapeHtml(city.name)}</h2><ul>${city.stores.map((store) =>
    `<li><strong>${escapeHtml(store.name)}</strong> · ${escapeHtml(KINDS[store.kind].name)} — 한국 정부가 지정한 식당</li>`,
  ).join('')}</ul></section>`).join('')
  return `<header><h1>해외 한식당</h1>${paragraph('농림축산식품부와 한식진흥원이 지정한 해외 우수 한식당을 도시별로 소개합니다. 방문 전에 영업 여부를 식당에 확인해 주세요.')}</header>${cities}`
}

export function createPrerenderPages() {
  const pages = [
    {
      path: '/', title: '바른인증식당 — 전국 인증 식당 찾기',
      description: '정부와 지자체가 지정한 전국 식당을 지도에서 찾아보고 인증·메뉴·위치 정보를 확인하세요.',
      body: `<header><h1>바른인증식당</h1><p>어디서 드시든, 안심되는 밥상</p></header>
        <section><h2>정부·지자체가 지정한 식당을 지도에서 찾아보세요</h2><p>안심식당, 식품안심업소, 모범음식점, 나트륨 줄이기 실천음식점 정보를 모아 지역·음식·인증으로 검색할 수 있습니다. 인증은 지정 정보를 보여주는 것이며, 앱이 식당의 맛이나 현재 안전을 보증하지 않습니다.</p></section>
        ${featuredGuides}
        <p><a href="/intro">서비스와 주요 기능 소개</a></p>`,
    },
    {
      path: '/intro', title: '서비스 소개 — 바른인증식당',
      description: '인증 식당을 지도에서 찾고, 메뉴와 위치를 확인하는 바른인증식당의 기능과 정보 기준을 소개합니다.',
      body: `<header><h1>어디서 드시든, 안심되는 밥상</h1><p>정부·지자체가 지정한 식당을 모아 지도에서 메뉴와 위치를 확인할 수 있습니다.</p></header>
        <section><h2>식당을 찾고 살펴보기</h2><p>지역, 음식, 인증으로 식당을 검색하고 지도에서 위치를 확인할 수 있습니다. 방문 기록${enabled('HEALTH_INPUT_ENABLED') ? '과 건강 필터' : ''} 등 일부 기능은 로그인 후 이용합니다.</p></section>
        ${featuredGuides}
        <section><h2>데이터 출처와 안내</h2>${DATA_SOURCES_DOC.sections.map(sectionMarkup).join('')}</section>`,
    },
    {
      path: '/help', title: '문의·신고 — 바른인증식당',
      description: '바른인증식당 이용 문의와 권리 침해 신고 방법, 식당 정보 오류 제보 방법을 안내합니다.',
      body: `<header><h1>문의와 신고</h1><p>앱 이용 문의와 권리 침해 신고를 접수합니다.</p></header>
        <section><h2>이용 문의</h2><p>문의 답변을 앱 알림으로 받으려면 로그인해 주세요. 이메일로도 문의할 수 있습니다.</p><p>이메일: <a href="mailto:leehyobum12@gmail.com">leehyobum12@gmail.com</a></p></section>
        <section><h2>권리 침해 신고와 식당 정보 제보</h2><p>권리 침해 신고는 로그인하지 않아도 접수할 수 있습니다. 식당 전화번호나 영업시간이 다르면 식당 상세 화면의 ‘정보가 달라요’에서 알려 주세요.</p></section>`,
    },
    {
      path: '/privacy', title: '개인정보처리방침 — 바른인증식당',
      description: '바른인증식당의 개인정보 수집·이용, 보관, 외부 서비스 및 광고 쿠키 사용 안내입니다.',
      body: legalBody(documents.PRIVACY_DOC),
    },
    {
      path: '/terms', title: '서비스 이용약관 — 바른인증식당',
      description: '바른인증식당 서비스의 성격, 이용 조건, 책임과 신고 방법을 안내합니다.',
      body: legalBody(documents.SERVICE_TERMS_DOC),
    },
    {
      path: '/abroad', title: '해외 우수 한식당 — 바른인증식당',
      description: '농림축산식품부와 한식진흥원이 지정한 해외 우수 한식당을 도시별로 확인하세요.',
      body: abroadBody(),
    },
    {
      path: '/guide', title: '식당 정보 가이드 — 바른인증식당',
      description: '인증 식당과 나트륨 정보를 올바르게 이해하는 방법을 안내합니다.',
      body: `<header><h1>식당 정보 가이드</h1><p>인증 식당과 공개 데이터, 나트륨 정보를 살펴볼 때 참고하세요.</p></header>
        <ul>${GUIDE_ARTICLES.map((article) => `<li><a href="/guide/${encodeURIComponent(article.slug)}"><strong>${escapeHtml(article.title)}</strong></a><p>${escapeHtml(article.description)}</p></li>`).join('')}</ul>`,
    },
    ...GUIDE_ARTICLES.map((article) => ({
      path: `/guide/${article.slug}`,
      title: `${article.title} — 바른인증식당 가이드`,
      description: article.description,
      body: guideBody(article),
    })),
  ]
  return pages.map((page) => ({ ...page, html: `<main class="seo-document">${page.body}</main>${footer}` }))
}

export function createSitemap(pages) {
  const urls = pages.map(({ path }) => `  <url><loc>${ORIGIN}${path === '/' ? '/' : path}</loc></url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

function replaceRoot(html, markup) {
  const start = html.indexOf('<div id="root">')
  const noscript = html.indexOf('<noscript>', start)
  const end = html.lastIndexOf('</div>', noscript)
  if (start < 0 || noscript < 0 || end < start) throw new Error('Could not locate the app root in dist/index.html')
  return `${html.slice(0, start)}<div id="root">${markup}</div>${html.slice(end + '</div>'.length)}`
}

function updateHead(html, page) {
  const canonical = `${ORIGIN}${page.path === '/' ? '/' : page.path}`
  const description = escapeHtml(page.description)
  let output = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(page.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${description}">`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${escapeHtml(page.title)}">`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${description}">`)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, '')
  const additions = [
    ['property="og:url"', canonical],
    ['property="og:type"', 'website'],
    ['property="og:site_name"', '바른인증식당'],
  ].filter(([attribute]) => !output.includes(`<meta ${attribute}`))
    .map(([attribute, content]) => `<meta ${attribute} content="${escapeHtml(content)}">`)
  return output.replace('</head>', `<link rel="canonical" href="${canonical}">\n    ${additions.join('\n    ')}\n  </head>`)
}

export function renderPage(shell, page) {
  return updateHead(replaceRoot(shell, page.html), page)
}

export async function writePrerenderedPages() {
  const pages = createPrerenderPages()
  const shell = await readFile(resolve(DIST, 'index.html'), 'utf8')
  for (const page of pages) {
    const html = renderPage(shell, page)
    const target = page.path === '/' ? resolve(DIST, 'index.html') : resolve(DIST, page.path.slice(1), 'index.html')
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, html)
  }
  await writeFile(resolve(DIST, 'sitemap.xml'), createSitemap(pages))
  return pages.map(({ path }) => path)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writePrerenderedPages().then((paths) => console.log(`Prerendered ${paths.length} SEO pages and sitemap.xml`))
}
