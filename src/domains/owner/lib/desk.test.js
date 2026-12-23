// node --test src/domains/owner/lib/desk.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { costOf, livePrice, packOf, priceFor, withLivePrices } from './menuCost.js'
import { leftText, soonDates, toneOf } from './ownerDates.js'
import { noticeText } from '../../../shared/utils/storeToday.js'

test('단위에서 양을 읽는다', () => {
  assert.deepEqual(packOf('15kg 망'), { size: 15000, measure: 'g' })
  assert.deepEqual(packOf('500g'), { size: 500, measure: 'g' })
  assert.deepEqual(packOf('18L 통'), { size: 18000, measure: 'ml' })
  assert.deepEqual(packOf('900ml 병'), { size: 900, measure: 'ml' })
  assert.deepEqual(packOf('30구 판'), { size: 30, measure: '개' })
  assert.deepEqual(packOf('상자'), { size: 1, measure: '개' })
  assert.deepEqual(packOf('0kg'), { size: 1, measure: '개' })
})
test('한 그릇 재료비', () => {
  const items = [
    { name: '양파', unit: '15kg 망', price: 15000, size: 15000, measure: 'g', use: 200 },
    { name: '계란', unit: '30구 판', price: 9000, size: 30, measure: '개', use: 2 },
    { name: '모름', unit: '', price: null, size: 1, measure: '개', use: 1 },
  ]
  assert.deepEqual(costOf({ items, servings: 2, extra: 300 }), { cost: 700, unknown: 1 })
  assert.deepEqual(costOf({ items: [], servings: 0, extra: 0 }), { cost: 0, unknown: 0 })
})
test('발주한 품목은 최근 가격을 따라간다', () => {
  const bought = [{ key: '양파|15kg망', last: { price: 30000 } }, { key: '쌀|20kg', last: null }]
  assert.equal(livePrice({ name: '양 파', unit: '15KG 망' }, bought), 30000)
  assert.equal(livePrice({ name: '양파', unit: '' }, bought), null)
  const note = withLivePrices({ items: [{ name: '양파', unit: '15kg 망', price: 1 }, { name: '쌀', unit: '20kg', price: 5 }] }, bought)
  assert.deepEqual(note.items.map((i) => i.price), [30000, 5])
})
test('재료비 비율에 맞는 가격', () => {
  assert.equal(priceFor(3000, 0.35), 8600)
  assert.equal(priceFor(3500, 0.35), 10000)
})
test('남은 날', () => {
  assert.equal(leftText('2026-12-23', '2026-12-23'), '오늘')
  assert.equal(leftText('2026-12-30', '2026-12-23'), '7일 남음')
  assert.equal(leftText('2026-12-20', '2026-12-23'), '3일 지났어요')
  assert.equal(toneOf('2026-12-30', '2026-12-23'), 'up')
  assert.equal(toneOf('2027-06-30', '2026-12-23'), 'calm')
  assert.equal(soonDates([{ due: '2027-01-22' }, { due: '2027-01-23' }], '2026-12-23').length, 1)
})
test('손님에게 보이는 말', () => {
  const t = '2026-12-23'
  assert.equal(noticeText({ status: 'closed', from: t, to: t }, t), '오늘 쉬어요')
  assert.equal(noticeText({ status: 'closed', from: '2026-12-22', to: '2026-12-26' }, t), '12월 26일까지 쉬어요')
  assert.equal(noticeText({ status: 'closed', from: '2026-12-25', to: '2026-12-25' }, t), '12월 25일에 쉬어요')
  assert.equal(noticeText({ status: 'closed', from: '2026-12-25', to: '2026-12-26' }, t), '12월 25일부터 12월 26일까지 쉬어요')
})
