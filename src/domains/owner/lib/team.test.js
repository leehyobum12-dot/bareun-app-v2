import test from 'node:test'
import assert from 'node:assert/strict'
import { healthSoon, hoursText, longWeek, monthBook, monthList, shiftMonth, staffMonth, stockRows, workedMinutes } from './team.js'

const shift = (day, start, end, rest = 0, staff = 'a') => ({ staff, day, start, end, rest })

test('밤을 넘겨 일하면 다음 날까지 센다', () => {
  assert.equal(workedMinutes(shift('2026-12-01', '22:00', '02:00', 30)), 210)
  assert.equal(hoursText(210), '3시간 30분')
  assert.equal(hoursText(180), '3시간')
})

test('시급은 일한 시간으로, 월급은 그대로. 나간 사람의 월급은 0', () => {
  const shifts = [shift('2026-12-01', '10:00', '15:00', 30), shift('2026-11-30', '10:00', '11:00')]
  const pays = [{ staff: 'a', month: '2026-12', amount: 20000, paidOn: '2026-12-25' }]
  const hourly = staffMonth({ id: 'a', payType: 'hour', pay: 10700 }, shifts, pays, '2026-12')
  assert.deepEqual([hourly.minutes, hourly.days, hourly.estimate, hourly.paid], [270, 1, 48150, 20000])
  assert.equal(staffMonth({ id: 'b', payType: 'month', pay: 2000000, leftOn: '2026-11-30' }, [], [], '2026-12').estimate, 0)
})

test('주 15시간 이상은 월요일부터 센다', () => {
  const week = [shift('2026-12-07', '09:00', '17:00'), shift('2026-12-13', '09:00', '16:00')]
  assert.equal(longWeek(week), true)
  assert.equal(longWeek([week[0], shift('2026-12-14', '09:00', '16:00')]), false)
})

test('건강진단은 30일 안만', () => {
  const staff = [{ healthDue: '2027-01-20' }, { healthDue: '2027-03-01' }, { healthDue: '2026-12-01', leftOn: '2026-12-02' }]
  assert.equal(healthSoon(staff, '2026-12-28').length, 1)
})

test('재고는 센 것에 그 다음 날부터 산 것을 더하고, 급한 것이 위로 온다', () => {
  const items = [{ key: '양파|망', name: '양파', unit: '망', usual: 3 }, { key: '파|단', name: '파', unit: '단', usual: 2 }]
  const orders = [{ day: '2026-12-20', items: [{ name: '양파', unit: '망', qty: 2 }] }, { day: '2026-12-22', items: [{ name: '양파', unit: '망', qty: 3 }] }]
  const rows = stockRows([{ key: '양파|망', name: '양파', unit: '망', qty: 0, low: 1, day: '2026-12-20' }, { key: '무|개', name: '무', unit: '개', qty: 0, low: 1, day: '2026-12-22' }], items, orders)
  assert.deepEqual(rows.map((r) => [r.name, r.have, r.status]), [['무', 0, 'out'], ['양파', 3, 'ok'], ['파', null, 'none']])
})

test('가계부는 발주와 급여를 더한다', () => {
  const data = {
    ledger: [{ day: '2026-12-02', kind: 'sales', category: 'card', amount: 500000 }, { day: '2026-12-03', kind: 'cost', category: 'rent', amount: 100000 }],
    orders: [{ day: '2026-12-02', items: [{ qty: 2, price: 10000 }] }],
    pays: [{ paidOn: '2026-12-10', month: '2026-11', amount: 50000 }],
  }
  const book = monthBook(data, '2026-12')
  assert.deepEqual([book.salesTotal, book.costTotal, book.profit, book.days], [500000, 170000, 330000, 1])
  assert.deepEqual(monthList(data, '2027-01-05'), ['2026-12', '2027-01'])
  assert.equal(shiftMonth('2027-01', -1), '2026-12')
})
