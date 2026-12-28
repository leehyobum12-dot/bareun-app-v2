import assert from 'node:assert/strict'
import { test } from 'node:test'
import { kstClock, openNow } from './openNow.js'

const MON = 1
const at = (h, m = 0, day = MON) => ({ day, at: h * 60 + m })

test('영업, 준비시간, 영업 전후를 가른다', () => {
  const hours = '[평일]11:30~20:45- 준비시간 15:00~17:00- 마지막 주문 20:00[주말]- 11:00~20:30'
  assert.deepEqual(openNow(hours, null, at(12)), { state: 'open', until: '20:45' })
  assert.deepEqual(openNow(hours, null, at(16)), { state: 'break', until: '17:00' })
  assert.deepEqual(openNow(hours, null, at(21)), { state: 'closed' })
  assert.deepEqual(openNow(hours, null, at(11, 10, 0)), { state: 'open', until: '20:30' })
})

test('쉬는 요일에는 영업 중이라고 하지 않는다', () => {
  assert.deepEqual(openNow('10:00~22:00', '매주 월요일', at(12)), { state: 'closed' })
  assert.deepEqual(openNow('10:00~22:00', '화, 수요일', at(12)), { state: 'open', until: '22:00' })
  assert.deepEqual(openNow('10:00~22:00', '1', at(12)), { state: 'closed' })
  assert.deepEqual(openNow('10:00~22:00', '설·추석 당일', at(12)), { state: 'open', until: '22:00' })
})

test('모르는 말이 있으면 아무것도 말하지 않는다', () => {
  assert.equal(openNow('월~금 07:00~20:00', null, at(12, 0, 6)), null)
  assert.equal(openNow('11:00~16:00※ 재료소진시 조기 마감', null, at(12)), null)
  assert.equal(openNow('10:00~22:00', '둘째, 넷째 월요일', at(12)), null)
  assert.equal(openNow('', null, at(12)), null)
})

test('요일을 나눠 적은 시간과 괄호 안의 준비시간을 읽는다', () => {
  const hours = '월~금 07:00~20:00 (브레이크타임 15:00~17:00, 라스트오더 19:30) / 토 07:00~15:00 (라스트오더 14:30)'
  assert.deepEqual(openNow(hours, '매주 일요일', at(16)), { state: 'break', until: '17:00' })
  assert.deepEqual(openNow(hours, '매주 일요일', at(12, 0, 6)), { state: 'open', until: '15:00' })
  assert.deepEqual(openNow(hours, '매주 일요일', at(12, 0, 0)), null)
  assert.deepEqual(openNow('화~일 11:00~21:00', '매주 월요일', at(12, 0, 0)), { state: 'open', until: '21:00' })
})

test('자정을 넘기는 가게는 새벽에도 영업 중이다', () => {
  assert.deepEqual(openNow('17:00~02:00', null, at(1)), { state: 'open', until: '02:00' })
  assert.deepEqual(openNow('00:00~24:00', null, at(3)), { state: 'open', until: null })
})

test('어느 나라에서 봐도 한국 시각으로 따진다', () => {
  assert.deepEqual(kstClock(new Date('2026-12-27T16:30:00Z')), { day: MON, at: 90 })
})
