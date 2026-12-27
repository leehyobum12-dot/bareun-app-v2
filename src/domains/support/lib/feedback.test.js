// 신고 글에서 새 번호를 찾는 규칙. 실행: node --test src/domains/support/lib/feedback.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newPhoneIn } from './feedback.js'

test('신고 글에서 새 번호를 찾는다', () => {
  assert.equal(newPhoneIn('새 번호: 064-123-4567\n', '064-711-7448'), '064-123-4567')
  assert.equal(newPhoneIn('0641234567 이에요', null), '064-123-4567')
  assert.equal(newPhoneIn('064-711-7448에서 064 123 4567로 바뀜', '064-711-7448'), '064-123-4567')
  assert.equal(newPhoneIn('0507-1234-5678', null), '0507-1234-5678')
  assert.equal(newPhoneIn('1588-1234로 거세요', null), '1588-1234')
})

test('옛 번호나 번호가 아닌 숫자는 고르지 않는다', () => {
  assert.equal(newPhoneIn('0647117448 틀려요', '064-711-7448'), '')
  assert.equal(newPhoneIn('사업자번호 123-45-67890, 2026-12-24에 확인', null), '')
  assert.equal(newPhoneIn('', null), '')
  assert.equal(newPhoneIn(null, null), '')
})
