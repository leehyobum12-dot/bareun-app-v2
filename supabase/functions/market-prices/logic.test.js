// node --test supabase/functions/market-prices/logic.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plainKey, readPage, reasonOf, toDaily } from './logic.js'

const row = (o) => ({ trd_clcln_ymd: '2026-12-22', gds_mclsf_nm: '양파', gds_sclsf_nm: '저장양파', plor_cd: '534000', unit_nm: 'kg', unit_tot_qty: '1000.000', totprc: '1300000.000', ...o })
const kind = (gds_mclsf_nm, gds_sclsf_nm, kg, price, o) => row({ gds_mclsf_nm, gds_sclsf_nm, unit_tot_qty: `${kg}`, totprc: `${kg * price}`, ...o })
const find = (rows, item) => toDaily(rows).filter((r) => r.item === item).map((r) => [r.variety, r.price])

test('1kg 가격은 물량으로 가중한 평균이다', () => {
  assert.deepEqual(toDaily([row(), row({ unit_tot_qty: '3000', totprc: '3000000' })]), [{ item: '양파', variety: '저장양파', day: '2026-12-22', price: 1075 }])
})
test('취소 거래, 아주 적은 물량, 기타, 잘못된 날짜와 단위는 뺀다', () => {
  assert.deepEqual(toDaily([row({ unit_tot_qty: '-200', totprc: '-1430000' }), row({ trd_clcln_ymd: '' }), row({ unit_nm: '개' }),
    kind('두릅', '참두릅', 50, 30000), kind('기타', '두류(기타)', 900, 5000), kind('깻잎', '기타', 900, 13000)]), [])
})
test('절반 넘게 팔린 품종이 품목을 대표하고, 나머지는 제 이름으로 남는다', () => {
  const rows = [kind('양파', '저장양파', 800, 1300), kind('양파', '자주양파', 200, 800), kind('양파', '양파(수입)', 900, 500, { plor_cd: '800CN' })]
  assert.deepEqual(find(rows, '양파'), [['저장양파', 1300]])
  assert.deepEqual(find(rows, '자주양파'), [['자주양파', 800]])
})
test('이름이 같아도 거의 안 팔린 품종은 품목 가격이 되지 않는다', () => {
  assert.deepEqual(find([kind('감귤', '감귤(일반)', 200, 9300), kind('감귤', '조생귤', 30000, 2200)], '감귤'), [['조생귤', 2200]])
  assert.deepEqual(find([kind('얼갈이배추', '알배기', 800, 1000), kind('얼갈이배추', '얼갈이배추(일반)', 200, 2300)], '얼갈이배추'), [['얼갈이배추', 2300]])
})
test('대표가 없으면 품목 이름으로는 나오지 않는다', () => {
  const rows = ['적포기', '청상추', '포기찹'].map((k) => kind('상추', k, 500, 12000))
  assert.deepEqual(find(rows, '상추'), [])
  assert.equal(toDaily(rows).length, 3)
})
test('거의 수입인 품목은 수입산으로 적는다', () => {
  assert.deepEqual(find([kind('파인애플', '골드', 300, 2300, { plor_cd: '800PH' }), kind('파인애플', '파인애플(수입)', 100, 2700, { plor_cd: '800PH' })], '파인애플'), [['수입산', 2400]])
})
test('시장 이름을 사장님이 적는 이름으로 바꾼다', () => {
  const names = (m, s) => toDaily([kind(m, s, 900, 1000)]).map((r) => [r.item, r.variety])[0]
  assert.deepEqual(names('마늘', '깐마늘 대서'), ['마늘', '깐마늘'])
  assert.deepEqual(names('풋고추', '청양'), ['풋고추', '청양고추'])
  assert.deepEqual(names('브로콜리(녹색꽃양배추)', '브로콜리(일반)'), ['브로콜리', '브로콜리'])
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
