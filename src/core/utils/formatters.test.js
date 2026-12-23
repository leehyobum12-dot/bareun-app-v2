// node --test src/core/utils/formatters.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { formatPhoneNumber } from './formatters.js'
import { PHONE } from '../security/validators.js'

const CASES = {
  '0647123456': '064-712-3456',
  '01012345678': '010-1234-5678',
  '021234567': '02-123-4567',
  '0212345678': '02-1234-5678',
  '050712345678': '0507-1234-5678',
  '05071234567': '0507-123-4567',
  '15881234': '1588-1234',
}

test('전화번호를 바른 자리에서 나누고 저장 검사를 통과한다', () => {
  for (const [raw, want] of Object.entries(CASES)) {
    assert.equal(formatPhoneNumber(raw), want)
    assert.equal(formatPhoneNumber(want), want)
    assert.match(want, PHONE)
  }
})

test('전화번호가 아닌 것은 저장할 수 없다', () => {
  for (const bad of ['064-12-3456', '1234', '전화 주세요', '064-123-45678', '9588-1234']) assert.doesNotMatch(bad, PHONE)
})

test('한 자씩 입력해도 숫자가 사라지지 않는다', () => {
  for (const raw of Object.keys(CASES)) {
    let typed = ''
    for (const c of raw) typed = formatPhoneNumber(typed + c)
    assert.equal(typed, CASES[raw])
  }
})
