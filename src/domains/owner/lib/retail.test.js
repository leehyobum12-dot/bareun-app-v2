// node --test src/domains/owner/lib/retail.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { againstRetail, findRetail, retailTag } from './retail.js'

const oil = { item: '식용유', names: ['식용유', '콩기름'], day: '2026-12-18', per: '1L', price: 5000, goods: [] }
const retail = [oil, { ...oil, item: '올리고당', names: ['올리고당'], per: '1kg' }]
const against = (unit, price, day = '2026-12-20') => againstRetail({ unit, last: { price, day } }, oil, '2026-12-25')

test('이름이 같을 때만 찾고, 앞에 붙은 상표는 떼고 본다', () => {
  assert.equal(findRetail('식 용 유', retail), oil)
  assert.equal(findRetail('백설 콩기름', retail), oil)
  assert.equal(findRetail('식용유(튀김용)', retail), oil)
  for (const name of ['튀김 식용유', '카놀라유', '백설', '']) assert.equal(findRetail(name, retail), null)
})
test('산 가격을 1L로 바꿔 견준다', () => {
  assert.deepEqual(against('18L 통', 54000), { price: 3000, gap: 2000 })
  assert.equal(against('900ml', 5400).gap, -1000)
  assert.equal(against('18L 통', 88000).gap, 0)
})
test('단위를 바꿀 수 없거나 오래전에 샀거나 가격이 없으면 견주지 않는다', () => {
  assert.equal(against('통', 54000), null)
  assert.equal(against('16kg 통', 54000), null)
  assert.equal(against('18L 통', 54000, '2026-10-01'), null)
  assert.equal(againstRetail({ unit: '18L', last: null }, oil, '2026-12-25'), null)
})
test('짧은 말', () => {
  assert.deepEqual([2000, -1000, 0].map((gap) => retailTag({ gap }).text), ['마트보다 싸게 삼', '마트보다 비싸게 삼', '마트와 비슷'])
})
