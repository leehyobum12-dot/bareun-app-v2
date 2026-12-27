// node --test supabase/functions/chain-brands/logic.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { foodBrands, readBrands } from './logic.js'

const row = (brandNm, indutyLclasNm = '외식', indutyMlsfcNm = '한식') => ({ brandNm, indutyLclasNm, indutyMlsfcNm, jnghdqrtrsRprsvNm: '대표자', brno: '1' })

test('답의 모양이 조금 달라도 줄을 읽고, 오류와 바뀐 칸 이름은 멈춘다', () => {
  const page = { resultCode: '00', totalCount: '2', items: [row('가'), row('나')] }
  for (const body of [page, { response: page }, { response: { header: { resultCode: '00' }, body: page } }, { ...page, items: { item: page.items } }]) {
    assert.deepEqual([readBrands(body).rows.length, readBrands(body).total], [2, 2])
  }
  assert.deepEqual(readBrands({ resultCode: '00', totalCount: 0, items: [] }), { rows: [], total: 0 })
  assert.throws(() => readBrands({ resultCode: '30', resultMsg: 'KEY' }), /30 KEY/)
  assert.throws(() => readBrands({}), /형식 다름/)
  assert.throws(() => readBrands({ resultCode: '00', items: [{ name: '가' }] }), /brandNm/)
})
test('외식만 남기고 이름을 견주기 좋게 고치며, 대표자와 사업자번호는 버린다', () => {
  assert.deepEqual(foodBrands([row('BHC 치킨 (비에이치씨)', '외식', '치킨'), row('bhc치킨', '외식', '치킨'), row('편의점', '도소매'), row('A')]), [{ name: 'bhc치킨', kind: '치킨' }])
})
