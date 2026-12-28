import assert from 'node:assert/strict'
import { test } from 'node:test'
import { previewHtml, previewStoreId } from './storePreview.js'

const ask = (path, agent) => new Request(`https://bareun-restaurant.shop${path}`, { headers: { 'user-agent': agent } })

test('미리보기를 만드는 프로그램이 식당 주소를 열 때만 바꾼다', () => {
  assert.equal(previewStoreId(ask('/r/1050', 'facebookexternalhit/1.1; kakaotalk-scrap/1.0')), '1050')
  assert.equal(previewStoreId(ask('/r/1050', 'Mozilla/5.0 (iPhone) Safari')), null)
  assert.equal(previewStoreId(ask('/r/abc', 'kakaotalk-scrap/1.0')), null)
  assert.equal(previewStoreId(ask('/', 'kakaotalk-scrap/1.0')), null)
})

test('식당 이름과 주소를 넣고, 이름의 기호는 태그가 되지 않게 바꾼다', () => {
  const page = '<head><meta property="og:title" content="앱" />\n<meta property="og:description" content="소개" /></head>'
  const out = previewHtml(page, { id: 7, store_name: '"돌"<담> $1', road_name: '제주시 한림로 1', main_menu: '국수' })
  assert.match(out, /og:title" content="&#34;돌&#34;&#60;담&#62; \$1 — 바른인증식당"/)
  assert.match(out, /og:description" content="제주시 한림로 1 · 국수"/)
  assert.match(out, /og:url" content="https:\/\/bareun-restaurant\.shop\/r\/7"/)
})
