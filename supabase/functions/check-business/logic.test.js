import test from 'node:test'
import assert from 'node:assert/strict'
import { readAnswer, toRequest } from './logic.js'

const N = '124-81-00998'
const answer = (valid, code, b_no = '1248100998') => ({ status_code: 'OK', data: [{ b_no, valid, ...(code && { status: { b_stt_cd: code } }) }] })

test('국세청에 보내는 것은 세 가지뿐이다', () => {
  assert.deepEqual(toRequest({ number: N, ownerName: '홍길동', openedOn: '2015-03-02' }),
    { businesses: [{ b_no: '1248100998', start_dt: '20150302', p_nm: '홍길동' }] })
})

test('영업 상태까지 본다', () => {
  assert.equal(readAnswer(answer('01', '01'), N), 'match')
  assert.equal(readAnswer(answer('01', '02'), N), 'suspended')
  assert.equal(readAnswer(answer('01', '03'), N), 'closed')
  assert.equal(readAnswer(answer('02'), N), 'mismatch')
})

test('모르는 답은 맞다고 여기지 않는다', () => {
  for (const body of [null, {}, { data: [] }, answer('01'), answer('01', '09'), answer('', '01'), answer('01', '01', '2208162517'),
    { data: [...answer('01', '01').data, ...answer('02').data] }]) {
    assert.equal(readAnswer(body, N), null)
  }
})
