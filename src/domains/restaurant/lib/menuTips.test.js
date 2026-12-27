import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blankRow, digits, readTips, startRows } from './menuTips.js'

test('가격은 숫자만 남긴다', () => {
  assert.equal(digits('12,000원'), '12000')
  assert.equal(digits('0'), '')
  assert.equal(digits('12345678'), '123456')
})

test('메뉴를 모르면 빈 줄, 알면 가격만 적는 줄로 시작한다', () => {
  assert.deepEqual(startRows([], null), [blankRow(), blankRow()])
  const rows = startRows([{ name: '고기 국수', price: 9000 }, { name: '만두', price: 5000 }, { name: '김밥', price: null }], [{ name: '고기국수', price: 9000 }, { name: '만두', price: 6000 }, { name: '수제비', price: 7000 }])
  assert.deepEqual(rows.map(({ name, price, guess }) => [name, price, guess]), [['고기 국수', '9000', null], ['만두', '6000', '5000'], ['김밥', '', null], ['수제비', '7000', null]])
  assert.deepEqual(readTips(rows), { tips: [], error: null })
  assert.deepEqual(startRows([{ name: '가'.repeat(21), price: null }, { name: '돈까스[대]', price: null }], null), [blankRow(), blankRow()])
})

test('바뀐 줄만 보내고, 지운 가격은 null로 보낸다', () => {
  const rows = [{ name: '만두', price: '', before: '6000' }, { name: '김밥', price: '3000', before: '3000' }, { name: ' 비빔  국수 ', price: '8000' }, blankRow()]
  assert.deepEqual(readTips(rows), { tips: [{ name: '만두', price: null }, { name: '비빔 국수', price: 8000 }], error: null })
  assert.ok(readTips([{ name: '', price: '8000' }]).error)
  assert.ok(readTips([{ name: '국수', price: '80' }]).error)
  assert.ok(readTips([{ name: '국수', price: '999999' }]).error)
})
