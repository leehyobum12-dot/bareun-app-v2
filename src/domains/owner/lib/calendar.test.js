import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dayPeople, monthCells, monthCounts } from './calendar.js'

test('달력은 일요일부터 일곱 칸씩이다', () => {
  const cells = monthCells('2026-12') // 2026-12-01은 화요일
  assert.equal(cells.length % 7, 0)
  assert.deepEqual(cells.slice(0, 3), [null, null, '2026-12-01'])
  assert.equal(cells.filter(Boolean).length, 31)
})

test('그만둔 뒤의 날에는 그 직원을 빼고, 기록이 있으면 남긴다', () => {
  const staff = [{ id: 'a' }, { id: 'b', leftOn: '2026-12-10' }]
  assert.deepEqual(dayPeople('2026-12-11', staff, [], []).map((r) => r.person.id), ['a'])
  assert.equal(dayPeople('2026-12-11', staff, [], [{ staff: 'b', day: '2026-12-11', kind: 'off' }]).length, 2)
})

test('한 달의 근태를 센다. 같은 날 두 번 일해도 하루다', () => {
  const shifts = [{ staff: 'a', day: '2026-12-01' }, { staff: 'a', day: '2026-12-01' }, { staff: 'b', day: '2026-12-01' }]
  const marks = [{ staff: 'a', day: '2026-12-02', kind: 'sick' }, { staff: 'a', day: '2026-11-30', kind: 'off' }]
  assert.deepEqual(monthCounts('2026-12', shifts, marks), { worked: 2, off: 0, leave: 0, sick: 1, absent: 0, work: 0 })
  assert.equal(monthCounts('2026-12', shifts, marks, 'b').sick, 0)
})
