// node --test src/domains/stamps/lib/diary.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addMonths, menuRows, menuTotal, monthCells, nthText, photoMonths, readMenus } from './diary.js'

test('달력 칸: 첫날의 요일만큼 비우고 그 달의 날수만큼 채운다', () => {
  const dec = monthCells('2026-12') // 12월 1일은 화요일
  assert.deepEqual(dec.slice(0, 3), [null, null, '2026-12-01'])
  assert.equal(dec.at(-1), '2026-12-31')
  assert.equal(monthCells('2028-02').filter(Boolean).length, 29)
  assert.equal(monthCells('2026-11')[0], '2026-11-01') // 일요일에 시작하는 달
})

test('달 넘기기: 해가 바뀌는 달도 맞다', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01')
  assert.equal(addMonths('2027-01', -1), '2026-12')
})

test('몇 번째 방문인지: 세 번째에 단골이 된다', () => {
  assert.deepEqual([1, 2, 3, 4].map(nthText), ['처음 간 곳', '2번째 방문', '3번째 방문 · 단골 도장을 받았어요', '4번째 방문'])
})

test('먹은 메뉴: 빈 줄은 버리고, 이름 없는 가격은 알려 준다', () => {
  const rows = [...menuRows([{ name: '갈치조림', price: 13000 }, { name: '공깃밥', price: null }]), { name: '  막걸리  한 병 ', price: '4000', typed: true }, { name: ' ', price: '', typed: true }]
  assert.deepEqual(readMenus(rows), { menus: [{ name: '갈치조림', price: 13000 }, { name: '공깃밥', price: null }, { name: '막걸리 한 병', price: 4000 }], missing: false })
  assert.equal(readMenus([{ name: '', price: '4000' }]).missing, true)
  assert.deepEqual(menuRows(undefined), [])
})

test('합계: 가격을 아는 메뉴가 둘 이상일 때만', () => {
  assert.equal(menuTotal([{ price: 13000 }, { price: null }, { price: 4000 }]), 17000)
  assert.equal(menuTotal([{ price: 13000 }, { price: null }]), null)
})

test('사진은 달마다 묶고, 종류를 고르면 그 종류만 남긴다', () => {
  const entries = [{ on: '2026-12-28', photos: ['u/3_people_a.jpg', 'u/3_food_b.jpg'] }, { on: '2026-12-01', photos: ['u/2_food_c.jpg'] }, { on: '2026-11-30', photos: ['u/1_people_d.jpg'] }]
  const names = (kind) => photoMonths(entries, kind).map(({ month, shots }) => [month, shots.map(({ path }) => path.at(-5)).join('')])
  assert.deepEqual(names(), [['2026-12', 'abc'], ['2026-11', 'd']])
  assert.deepEqual(names('food'), [['2026-12', 'bc']])
})
