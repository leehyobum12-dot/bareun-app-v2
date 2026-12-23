// node --test supabase/functions/market-prices/logic.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plainKey, readPage, reasonOf, toDaily } from './logic.js'

const row = (o) => ({ exmn_ymd: '20261222', se_nm: '도매', item_nm: '양파', vrty_nm: '양파', exmn_dd_cnvs_prc: '1,100', ...o })

test('시장이 여럿이면 하루 평균을 낸다', () => {
  assert.deepEqual(toDaily([row(), row({ exmn_dd_cnvs_prc: 1300 })]), [{ item: '양파', variety: '양파', day: '2026-12-22', price: 1200 }])
})
test('소매, 빈 가격, 0원, 잘못된 날짜는 뺀다', () => {
  assert.deepEqual(toDaily([row({ se_nm: '소매' }), row({ exmn_dd_cnvs_prc: null }), row({ exmn_dd_cnvs_prc: '0' }), row({ exmn_ymd: '' })]), [])
})
test('칸 이름이 다르면 멈춘다', () => {
  assert.throws(() => toDaily([{ ymd: '20261222' }]), /없는 칸/)
})
test('한 줄만 오거나 비어 있어도 읽는다', () => {
  const page = (items, code = '0') => ({ response: { header: { resultCode: code, resultMsg: 'x' }, body: { items, totalCount: 1 } } })
  assert.equal(readPage(page({ item: row() })).rows.length, 1)
  assert.equal(readPage(page('')).rows.length, 0)
  assert.throws(() => readPage(page('', '30')), /오류 30/)
  assert.throws(() => readPage({}), /형식 다름/)
})
test('인증키는 두 모양 모두 받는다', () => {
  assert.equal(plainKey(' ab%2Bc%3D%3D\n'), 'ab+c==')
  assert.equal(plainKey('ab+c=='), 'ab+c==')
  assert.equal(plainKey(undefined), '')
})
test('거절된 까닭을 꺼낸다', () => {
  assert.equal(reasonOf('<errMsg>SERVICE ERROR</errMsg><returnReasonCode>30</returnReasonCode>'), '30 SERVICE ERROR')
  assert.equal(reasonOf('{"cmmMsgHeader":{"returnReasonCode":"20"}}'), '20')
  assert.equal(reasonOf('Forbidden'), 'Forbidden')
})
