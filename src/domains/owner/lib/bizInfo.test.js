import test from 'node:test'
import assert from 'node:assert/strict'
import { isBizNumber, isPastDate } from './bizInfo.js'
import { formatDate } from '../../../core/utils/formatters.js'

test('실제로 쓰는 번호는 통과하고 지어낸 번호는 막는다', () => {
  for (const ok of ['124-81-00998', '2208162517']) assert.equal(isBizNumber(ok), true, ok)
  for (const bad of ['000-00-00000', '123-45-67890', '124-81-00999', '100-00-00009', '', '124-81']) assert.equal(isBizNumber(bad), false, bad)
})

test('달력에 있는 지난 날짜만 받는다', () => {
  const now = Date.parse('2026-12-24T16:00:00Z') // 한국은 25일 새벽 1시
  for (const ok of ['2015-03-02', '2024-02-29', '2026-12-25']) assert.equal(isPastDate(ok, now), true, ok)
  for (const bad of ['2026-12-26', '2023-02-29', '2015-13-01', '1899-12-31', '20150302', '']) assert.equal(isPastDate(bad, now), false, bad)
})

test('날짜에 하이픈을 넣는다', () => {
  assert.equal(formatDate('2015'), '2015')
  assert.equal(formatDate('201503'), '2015-03')
  assert.equal(formatDate('2015년 03월 02일'), '2015-03-02')
})
