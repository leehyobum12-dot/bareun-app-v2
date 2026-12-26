import test from 'node:test'
import assert from 'node:assert/strict'
import { licensesOf, penaltiesOf, readAnswer, searchWord } from './logic.js'

const store = { store_name: '예시 오름', road_name: '제주특별자치도 제주시 예시로17길 2, 2층 (일도이동)', lot_num: null, licensed_on: '1992-05-08' }
const row = (LCNS_NO, PRMS_DT, ADDR = '제주특별자치도 제주시 예시로17길 2(2층 일도이동)', BSSH_NM = '예시오름') => ({ LCNS_NO, PRMS_DT, ADDR, BSSH_NM })

test('이름에서 찾을 말', () => {
  assert.equal(searchWord('향원복집'), '향원복집')
  assert.equal(searchWord('A&B/견본 국밥집(본점)'), '국밥집')
  assert.equal(searchWord('&'), null)
})

test('이름, 신고일, 시군구가 같은 곳만 같은 가게로 본다', () => {
  assert.deepEqual(licensesOf(store, [row('1', '19920508'), row('2', '19920508', '부산광역시 중구 예시로17길 2')]), ['1'])
  assert.deepEqual(licensesOf(store, [row('1', '19920509')]), [])
  assert.deepEqual(licensesOf(store, [row('1', '19920508', undefined, '예시오름식당')]), [])
  assert.deepEqual(licensesOf(store, [row('1', '19920508'), row('2', '19920508')]), []) // 둘이면 고르지 않는다
})

test('같은 건물에 같은 이름으로 낸 다른 신고도 함께 본다', () => {
  const rows = [row('1', '19920508'), row('2', '20261209'), row('3', '20200101', '제주특별자치도 제주시 예시로17길 21')]
  assert.deepEqual(licensesOf(store, rows), ['1', '2'])
})

test('자료가 없다는 답만 빈 목록이고, 나머지는 멈춘다', () => {
  assert.deepEqual(readAnswer({ I2630: { total_count: '0', RESULT: { CODE: 'INFO-200' } } }, 'I2630'), { rows: [], total: 0 })
  assert.equal(readAnswer({ I2630: { total_count: '2', RESULT: { CODE: 'INFO-000' }, row: [{}, {}] } }, 'I2630').rows.length, 2)
  for (const body of [null, {}, { I2630: {} }, { RESULT: { CODE: 'INFO-100' } }, { I2630: { RESULT: { CODE: 'INFO-300' } } }, { I2630: { RESULT: { CODE: 'INFO-000' }, total_count: '0' } }]) {
    assert.throws(() => readAnswer(body, 'I2630'))
  }
})

test('처분에서 대표자 이름과 전화번호는 버리고, 다른 가게가 섞이면 멈춘다', () => {
  const penalty = { LCNS_NO: '1', DSPS_DCSNDT: '20260506', DSPS_TYPECD_NM: '영업정지', VILTCN: '위반', PRSDNT_NM: '홍길동', TELNO: '064' }
  assert.deepEqual(penaltiesOf('1', [penalty]), [{ on: '2026-05-06', type: '영업정지', reason: '위반' }])
  assert.throws(() => penaltiesOf('2', [penalty]))
})
