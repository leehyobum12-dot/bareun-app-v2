// node --test src/domains/owner/lib/supply.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { counter, findMarket, orderRhythm, suggestItems, summarizeItems, trendOf, weightOf } from './supply.js'

const onion = (qty, price = 18000) => ({ name: '양파', unit: '15kg 망', qty, price })
const order = (day, ...items) => ({ id: day, day, items })
const weekly = [order('2026-12-16', onion(3, 19500)), order('2026-12-09', onion(4, 19000)), order('2026-12-02', onion(3, 18500)),
  order('2026-11-25', onion(2, 17500)), order('2026-11-18', onion(3, 18000))]

test('평소 수량, 주기, 가장 싸게 산 날', () => {
  const [item] = summarizeItems(weekly)
  assert.equal(item.usual, 3)
  assert.equal(item.gap, 7)
  assert.equal(item.lowest.day, '2026-11-25')
  assert.equal(item.last.price, 19500)
})
test('세 번이 안 되면 지난번 수량, 주기는 말하지 않는다', () => {
  const [item] = summarizeItems(weekly.slice(0, 2))
  assert.equal(item.enough, false)
  assert.equal(item.usual, 3)
  assert.equal(item.gap, null)
})
test('띄어쓰기가 달라도 같은 품목, 같은 날은 합친다', () => {
  const items = summarizeItems([order('2026-12-16', onion(1, 100), { name: '양 파', unit: '15KG망', qty: 2, price: null })])
  assert.equal(items.length, 1)
  assert.equal(items[0].usual, 3)
  assert.equal(items[0].last.price, 100)
})
test('반 개로 사는 품목은 반 개 단위, 0이 되지 않는다', () => {
  const meat = (...list) => summarizeItems(list.map((qty, i) => order(`2026-12-0${9 - i}`, { name: '고기', unit: 'kg', qty, price: null })))[0].usual
  assert.equal(meat(0.5, 0.1, 0.1), 0.5)
  assert.equal(meat(2.5, 2.5, 3), 2.5)
})
test('매달 사는 품목은 지난주에 샀으면 권하지 않는다', () => {
  const oil = { name: '식용유', unit: '18L 통', qty: 1, price: 52000 }
  const orders = [order('2026-12-16', onion(3), oil), order('2026-12-09', onion(3)), order('2026-12-02', onion(3)), order('2026-11-16', oil), order('2026-10-17', oil)]
  assert.deepEqual(suggestItems(summarizeItems(orders), '2026-12-16', '2026-12-23').map((i) => i.name), ['양파'])
})
test('발주할 날', () => {
  assert.deepEqual(orderRhythm(weekly, '2026-12-23'), { last: '2026-12-16', gap: 7, next: '2026-12-23', due: true })
  assert.equal(orderRhythm(weekly, '2026-12-20').due, false)
  assert.equal(orderRhythm([], '2026-12-16').last, null)
})
test('단위에서 무게와 세는 말', () => {
  assert.equal(weightOf('15kg 망'), 15)
  assert.equal(weightOf('500 g 봉'), 0.5)
  assert.equal(weightOf('18L 통'), null)
  assert.equal(weightOf('0kg'), null)
  assert.equal(counter('15kg 망'), '망')
  assert.equal(counter('kg'), 'kg')
  assert.equal(counter('1kg'), '개')
  assert.deepEqual(['4개 묶음', '30구 판', '30개입 상자', '10개', '500g 10봉'].map(counter), ['묶음', '판', '상자', '개', '봉'])
})
test('시세는 이름이 똑같을 때만', () => {
  const prices = [{ item: '양파', variety: '만생양파', day: '2026-12-10', price: 9 }, { item: '양파', variety: '저장양파', day: '2026-12-22', price: 1 },
    { item: '대파', variety: '대파', day: '2026-12-22', price: 2 }, { item: '마늘', variety: '깐마늘', day: '2026-12-22', price: 4 },
    { item: '표고버섯', variety: '표고버섯', day: '2026-12-22', price: 5 }]
  assert.equal(findMarket('양파', prices).price, 1)
  assert.equal(findMarket('깐양파', prices), null)
  assert.equal(findMarket('대파', prices).price, 2)
  assert.equal(findMarket('파', prices), null)
  assert.equal(findMarket('깐마늘(국산)', prices).price, 4)
  assert.equal(findMarket('표고', prices).price, 5)
  assert.equal(findMarket('버섯', prices), null)
})
test('지난주와 비교', () => {
  assert.equal(trendOf({ price: 100, before: null }), null)
  assert.equal(trendOf({ price: 102, before: 100 }).tone, '')
  assert.equal(trendOf({ price: 90, before: 100 }).tone, 'down')
})
