// node --test src/domains/restaurant/lib/search.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { searchColumns, searchWords, spellings, suggestKeyword } from './search.js'

test('검색어를 낱말로 나눈다', () => {
  assert.deepEqual(searchWords('성산  해장국'), ['성산', '해장국'])
  assert.deepEqual(searchWords('애월 맛집 추천'), ['애월'])
  assert.deepEqual(searchWords('맛집'), ['맛집'])
  assert.deepEqual(searchWords('이도2동 삼도1동 국수 2인분'), ['이도이동', '삼도일동', '국수', '2인분'])
  assert.deepEqual(searchWords('  '), [])
  assert.equal(searchWords('가 나 다 라 마 바 사').length, 5)
})

test('한 글자는 주소에서 찾지 않는다', () => {
  assert.ok(!searchColumns('회').includes('lot_num'))
  assert.ok(searchColumns('애월').includes('lot_num'))
})

test('잘못 쓴 말에 비슷한 메뉴나 동네를 권한다', () => {
  const stores = [{ main_menu: '해장국, 몸국' }, { main_menu: '해장국' }, { main_menu: '갈치조림,갈치구이' }, { main_menu: null }]
  assert.equal(suggestKeyword('헤장국', stores), '해장국')
  assert.equal(suggestKeyword('성산 헤장국', stores, ['성산읍']), '성산 해장국')
  assert.equal(suggestKeyword('갈치조립', stores), '갈치조림')
  assert.equal(suggestKeyword('에월', stores, ['애월읍']), null) // '애월읍'과는 자모 네 개가 다르다
  assert.equal(suggestKeyword('해장국', stores), null)
  assert.equal(suggestKeyword('떡볶이', stores), null)
})

test('다르게 적는 같은 말을 함께 찾는다', () => {
  assert.deepEqual(spellings('흑돼지돈가스'), ['흑돼지돈가스', '흑돼지돈까스', '흑돼지돈카츠'])
  assert.deepEqual(spellings('갈치'), ['갈치'])
})
