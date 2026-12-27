import assert from 'node:assert/strict'
import { test } from 'node:test'
import { factLines, hourLines, menuPrices } from './facts.js'

test('한 줄로 붙어 온 영업시간을 줄로 나눈다', () => {
  assert.deepEqual(hourLines('[평일]11:30~20:45- 준비시간 15:45~17:30- 마지막 주문 14:30, 19:30[주말]- 11:00~20:30'),
    ['평일 11:30~20:45', '준비시간 15:45~17:30', '마지막 주문 14:30, 19:30', '주말 11:00~20:30'])
  assert.deepEqual(hourLines('- 11:00 ~ 19:30- 준비시간 15:00 ~ 17:00'), ['11:00~19:30', '준비시간 15:00~17:00'])
  assert.deepEqual(hourLines('- 10:30~21:30<br>- 준비시간 15:30~17:00'), ['10:30~21:30', '준비시간 15:30~17:00'])
  assert.deepEqual(hourLines('월~금 07:00~20:00 (브레이크타임 15:00~17:00) / 토 07:00~15:00'), ['월~금 07:00~20:00 (브레이크타임 15:00~17:00)', '토 07:00~15:00'])
  assert.deepEqual(hourLines('11:00~16:00※ 재료소진시 조기 마감'), ['11:00~16:00', '재료소진시 조기 마감'])
  assert.deepEqual(hourLines('11:00 - 21:00'), ['11:00 - 21:00'])
  assert.deepEqual(hourLines('매주 수요일 / 설·추석 연휴'), ['매주 수요일 / 설·추석 연휴'])
  assert.deepEqual(hourLines(null), [])
})

test('한국어 화면은 자료에 적힌 말을 그대로 쓴다', () => {
  assert.deepEqual(factLines('매주 월요일'), [{ text: '매주 월요일', korean: false }])
})

test('대표 메뉴에 가격을 붙인다', () => {
  const prices = [{ name: '칼 국수', price: 7000 }, { name: '김밥', price: 3000 }, { name: '김밥', price: 3500 }]
  assert.deepEqual(menuPrices(['칼국수', '만두'], prices), [{ name: '칼국수', price: 7000 }, { name: '만두', price: null }, { name: '김밥', price: 3000 }])
  assert.deepEqual(menuPrices(['만두'], null), [{ name: '만두', price: null }])
  assert.deepEqual(menuPrices(['칼국수', '김밥', '만두'], prices, [{ name: '칼국수', price: 8000, people: 2 }, { name: '김밥', price: 4000, people: 1 }, { name: '만두', price: 5000, people: 1 }, { name: '수제비', price: 7500, people: 1 }]),
    [{ name: '칼국수', price: 8000, people: 2 }, { name: '김밥', price: 3000 }, { name: '만두', price: 5000, people: 1 }, { name: '수제비', price: 7500, people: 1 }])
})
