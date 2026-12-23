// node --test src/domains/local/lib/local.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dayText, progressOf, suspicionsOf } from './local.js'

test('날짜', () => {
  assert.equal(dayText('2026-12-20', 2026), '12월 20일')
  assert.equal(dayText('2025-03', 2026), '2025년 3월')
})

test('추천이 어디까지 왔는지', () => {
  assert.deepEqual([progressOf({ state: 'waiting', picks: 2 }).step, progressOf({ state: 'waiting', picks: 3 }).step], [2, 3])
  assert.match(progressOf({ state: 'waiting', picks: 2 }).text, /1명이 더/)
  assert.match(progressOf({ state: 'waiting', picks: 0 }, '2026-12-30').text, /7일이 되는/)
  assert.equal(progressOf({ state: 'waiting', picks: 0, heritage: true }).step, 3)
  assert.equal(progressOf({ state: 'closed', picks: 5 }).ask, true)
})

test('광고 의심: 가입이나 추천이 한날에 몰리면 알린다', () => {
  const pick = (joined, on) => ({ joined, on })
  assert.deepEqual(suspicionsOf([pick('2026-01-01', '2026-12-01'), pick('2026-01-02', '2026-12-01')]), [])
  assert.equal(suspicionsOf([pick('2026-01-01', '2026-12-01'), pick('2026-01-01', '2026-12-02')]).length, 1)
  assert.equal(suspicionsOf(Array(3).fill(pick('2026-01-01', '2026-12-01'))).length, 2)
  assert.deepEqual(suspicionsOf([pick(null, '2026-12-01'), pick(null, '2026-12-02')]), [])
})
