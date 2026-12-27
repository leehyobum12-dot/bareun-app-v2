// node --test src/domains/stamps/lib/diary.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addMonths, monthCells, nthText } from './diary.js'

test('달력 칸: 첫날의 요일만큼 비우고 그 달의 날수만큼 채운다', () => {
  const dec = monthCells('2026-12') // 12월 1일은 화요일
  assert.deepEqual(dec.slice(0, 3), [null, null, '2026-12-01'])
  assert.equal(dec.at(-1), '2026-12-31')
  assert.equal(monthCells('2028-02').filter(Boolean).length, 29)
  assert.equal(monthCells('2026-11')[0], '2026-11-01') // 일요일에 시작하는 달
})

test('달 넘기기: 해가 바뀌는 달도 맞다', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01')
  assert.equal(addMonths('2027-01', -1), '2026-12')
})

test('몇 번째 방문인지: 세 번째에 단골이 된다', () => {
  assert.deepEqual([1, 2, 3, 4].map(nthText), ['처음 간 곳', '2번째 방문', '3번째 방문 · 단골 도장을 받았어요', '4번째 방문'])
})
