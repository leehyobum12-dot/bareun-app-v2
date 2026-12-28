// node --test src/domains/owner/lib/places.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { amountOf, cheaperThan, comparePlaces, knownPlaces, lastPriceAt, missedSaving } from './places.js'
import { summarizeItems } from './supply.js'

const TODAY = '2026-12-24'
const buy = (day, place, price, unit = '15kg 망', name = '양파') => ({ id: day + place + unit, day, items: [{ name, unit, qty: 1, price, place }] })

test('단위에 든 양은 한 번만 나올 때만 안다', () => {
  assert.deepEqual(amountOf('10kg 상자'), { size: 10000, measure: 'g' })
  assert.deepEqual(amountOf('1.8L 병'), { size: 1800, measure: 'ml' })
  assert.deepEqual(amountOf('30구 판'), { size: 30, measure: '개' })
  for (const unit of ['상자', '500g 10봉', '500g x 10', '0kg', 'kg']) assert.equal(amountOf(unit), null, unit)
})
test('단위가 달라도 1kg 가격으로 견준다', () => {
  const r = comparePlaces({ name: '양파', unit: '15kg 망' }, [buy('2026-12-20', '한라상회', 18000), buy('2026-12-22', '동문시장', 13500, '10kg 망')], TODAY)
  assert.equal(r.best.place, '한라상회')
  assert.equal(r.saving, 150)
  assert.equal(r.per, '1kg')
})
test('곳마다 가장 최근 가격만 쓴다. 예전에 쌌던 것은 상관없다', () => {
  const r = comparePlaces({ name: '양파', unit: '15kg 망' }, [buy('2026-12-12', '한라상회', 9000), buy('2026-12-22', '한라상회', 21000), buy('2026-12-21', '동문시장', 18000)], TODAY)
  assert.equal(r.best.place, '동문시장')
})
test('오래된 가격은 추천하지 않고 뒤로 보낸다', () => {
  const r = comparePlaces({ name: '양파', unit: '15kg 망' }, [buy('2026-10-01', '한라상회', 9000), buy('2026-12-22', '동문시장', 18000)], TODAY)
  assert.equal(r.best, null)
  assert.deepEqual(r.offers.map((o) => [o.place, o.old]), [['동문시장', false], ['한라상회', true]])
})
test('자주 사는 품목은 2주, 가끔 사는 품목은 두 달까지 견준다', () => {
  const weekly = ['2026-12-22', '2026-12-15', '2026-12-08', '2026-12-01'].map((d) => buy(d, '한라상회', 100))
  assert.equal(comparePlaces({ name: '양파', unit: '15kg 망' }, weekly, TODAY).within, 14)
  const monthly = ['2026-12-20', '2026-11-20', '2026-10-21'].map((d) => buy(d, '한라상회', 100))
  assert.equal(comparePlaces({ name: '양파', unit: '15kg 망' }, monthly, TODAY).within, 60)
})
test('무게를 모르는 단위, 다른 이름은 섞지 않는다', () => {
  const orders = [buy('2026-12-20', '한라상회', 18000, '상자'), buy('2026-12-22', '동문시장', 13500, '10kg 망'), buy('2026-12-22', '동문시장', 1, '상자', '적양파')]
  assert.equal(comparePlaces({ name: '양파', unit: '상자' }, orders, TODAY).offers.length, 1)
})
test('값이 같거나 한 곳뿐이면 어디가 싸다고 말하지 않는다', () => {
  assert.equal(comparePlaces({ name: '양파', unit: '15kg 망' }, [buy('2026-12-20', '가', 100), buy('2026-12-21', '나', 100)], TODAY).best, null)
  assert.equal(comparePlaces({ name: '양파', unit: '15kg 망' }, [buy('2026-12-20', '가', 100), buy('2026-12-21', '가 ', 90)], TODAY).best, null)
})
test('적는 중에 더 쌌던 곳을 알려 준다', () => {
  const orders = [buy('2026-12-20', '한라상회', 18000)]
  const line = { name: '양파', unit: '15kg 망', price: 19500, place: '동문시장' }
  assert.equal(cheaperThan(line, orders, TODAY).saving, 100)
  assert.equal(cheaperThan({ ...line, price: 17000 }, orders, TODAY), null)
  assert.equal(cheaperThan({ ...line, place: '한라 상회' }, orders, TODAY), null)
  assert.equal(cheaperThan({ ...line, place: '' }, orders, TODAY), null)
})
test('산 곳 목록, 그곳의 마지막 가격, 예전 기록', () => {
  const orders = [buy('2026-12-20', '한라상회', 18000), buy('2026-12-22', '한라 상회', 19000), buy('2026-12-21', undefined, 5)]
  assert.deepEqual(knownPlaces(orders), ['한라 상회'])
  assert.equal(lastPriceAt({ name: '양파', unit: '15kg 망' }, '한라상회', orders), 19000)
  assert.equal(lastPriceAt({ name: '양파', unit: '10kg 망' }, '한라상회', orders), null)
  assert.equal(summarizeItems(orders)[0].last.place, '한라 상회')
})

test('가장 싼 곳 값이었다면 덜 썼을 금액은 최근 30일에 산 수량으로 센다', () => {
  // 1kg에 한라상회 1,200원, 동문시장 1,350원. 동문시장 10kg 두 망은 24,000원이면 됐다
  const orders = [buy('2026-12-20', '한라상회', 18000), { id: 'b', day: '2026-12-22', items: [{ name: '양파', unit: '10kg 망', qty: 2, price: 13500, place: '동문시장' }] }]
  const items = summarizeItems(orders)
  assert.equal(missedSaving(items, orders, TODAY), 3000)
  // 30일보다 오래된 발주는 세지 않는다
  assert.equal(missedSaving(items, orders, '2027-01-25'), 0)
})
test('견줄 곳이 한 곳뿐이거나 최근 30일에 가장 싼 곳에서만 샀으면 0', () => {
  const one = [buy('2026-12-20', '한라상회', 18000), buy('2026-12-22', '한라상회', 18000)]
  assert.equal(missedSaving(summarizeItems(one), one, TODAY), 0)
  // 동문시장이 더 비쌌지만 세는 기간(7일)보다 전에 산 것이라 세지 않는다
  const cheapest = [buy('2026-12-20', '한라상회', 18000), buy('2026-12-01', '동문시장', 21000)]
  assert.equal(comparePlaces({ name: '양파', unit: '15kg 망' }, cheapest, TODAY).best.place, '한라상회')
  assert.equal(missedSaving(summarizeItems(cheapest), cheapest, TODAY, 7), 0)
  assert.equal(missedSaving(summarizeItems(cheapest), cheapest, TODAY), 3000)
})
