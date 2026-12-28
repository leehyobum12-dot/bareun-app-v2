import { test } from 'node:test'
import assert from 'node:assert/strict'
import { missing, todayBook } from './today.js'

const empty = { orders: [], ledger: [], shifts: [], pays: [], stock: [], staff: [] }
const today = '2026-12-28'

test('오늘 적은 것과 쓴 돈', () => {
  const book = todayBook({ ...empty,
    orders: [{ id: 'o', day: today, items: [{ name: '양파', unit: '망', qty: 2, price: 15000 }] }],
    ledger: [{ id: 'e', day: today, kind: 'cost', category: 'rent', amount: 1000 }],
    staff: [{ id: 's', name: '민수' }], shifts: [{ id: 'w', staff: 's', day: today, start: '11:00', end: '16:00' }],
  }, today)
  assert.deepEqual([book.sales, book.spent, book.workers, book.done.map((d) => d.tag)], [null, 31000, 1, ['발주', '근무', '지출']])
})

test('아무것도 적은 적이 없으면 빠졌다고 하지 않는다', () => {
  assert.deepEqual(missing({ ...empty, staff: [{ id: 's', name: '민수' }] }, today), [])
})

test('적던 것이 비면 알린다', () => {
  const list = missing({ ...empty,
    ledger: [{ id: 'e', day: '2026-12-20', kind: 'sales', category: 'card', amount: 1 }],
    staff: [{ id: 's', name: '민수' }], shifts: ['2026-12-20', '2026-12-13'].map((day) => ({ id: day, staff: 's', day })),
    stock: [{ key: 'k', name: '식용유', day: '2026-12-01' }],
  }, today)
  assert.deepEqual(list.map((l) => l.tag), ['매출', '근무', '재고'])
})
