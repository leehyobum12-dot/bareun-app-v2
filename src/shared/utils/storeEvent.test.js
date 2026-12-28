import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eventLine, eventTitle } from './storeEvent.js'

const base = { kind: 'price', menu: '갈치조림', regular: 15000, price: 13000, days: 'weekday', from: '13:30', to: '15:00', until: '2027-01-10' }

test('값을 내린 행사는 값, 때, 끝나는 날을 한 줄에 적는다', () => {
  assert.equal(eventLine(base), '갈치조림 13,000원 · 평일 13:30~15:00 · 1월 10일까지')
})

test('매일이고 시간이 없으면 때를 적지 않는다', () => {
  assert.equal(eventLine({ ...base, kind: 'new', price: null, days: 'all', from: null, to: null }), '새 메뉴 갈치조림 · 1월 10일까지')
})

test('하나 더 주는 행사', () => {
  assert.equal(eventTitle({ kind: 'extra', menu: '고기국수', extra: '공깃밥' }), '고기국수 시키면 공깃밥 더')
})
