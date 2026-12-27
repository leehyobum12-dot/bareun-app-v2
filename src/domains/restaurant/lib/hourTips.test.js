import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALL_DAY, closedValue, formatClosed, formatHours, pickShown } from './hourTips.js'

test('두 사람이 같게 알려 준 값이 공공 자료보다 먼저', () => {
  assert.deepEqual(pickShown('11:00~20:00', { value: '10:00~21:00', people: 2 }), { source: 'guest', value: '10:00~21:00', people: 2 })
})

test('한 사람의 값은 공공 자료 옆에만 적는다', () => {
  assert.deepEqual(pickShown('11:00~20:00', { value: '10:00~21:00', people: 1 }), { source: 'public', other: '10:00~21:00' })
  assert.deepEqual(pickShown(null, { value: '10:00~21:00', people: 1 }), { source: 'guest', value: '10:00~21:00', people: 1 })
  assert.equal(pickShown(null, undefined), null)
})

test('저장한 값을 화면의 말로', () => {
  assert.equal(formatHours(ALL_DAY), '24시간 영업')
  assert.equal(formatHours('11:00~21:00'), '11:00~21:00')
  assert.equal(formatClosed('none'), '연중무휴')
  assert.equal(formatClosed('01'), '매주 월요일, 일요일')
  assert.equal(closedValue([2, 1]), '12')
})
