import { test } from 'node:test'
import assert from 'node:assert/strict'
import { moneyValue, readSay } from './say.js'

const today = '2026-12-28'
const staff = [{ id: 's1', name: '민수', start: '10:00', end: '16:00', rest: 30 }, { id: 's2', name: '준호', start: '17:00', end: '23:00', rest: 0 }]
const known = [{ name: '양파', unit: '15kg 망' }, { name: '식용유', unit: '18L 통' }, { name: '깐마늘', unit: '1kg 봉' }]
const read = (text) => readSay(text, { staff, known, today })
const pick = (text, ...keys) => read(text).items.map((i) => Object.fromEntries(keys.map((k) => [k, i[k]])))

test('돈을 읽는다', () => {
  for (const [text, value] of [['3만 원', 30000], ['32만원', 320000], ['8천 원', 8000], ['만오천 원', 15000], ['1만 5천원', 15000], ['30,000원', 30000], ['삼만 원', 30000], ['100만', 1000000], ['500원', 500]]) {
    assert.equal(moneyValue(text), value, text)
  }
})

test('시안의 문장을 발주, 근무, 못 알아들은 말로 나눈다', () => {
  const { items, other } = read('양파 두 망 3만 원에 샀고, 민수는 오늘 11시에 나왔어. 냉장고 문 고쳐야 해.')
  assert.deepEqual(items.map((i) => i.type), ['buy', 'shift'])
  assert.deepEqual([items[0].name, items[0].unit, items[0].qty, items[0].total], ['양파', '15kg 망', 2, 30000])
  assert.deepEqual([items[1].start, items[1].end, items[1].rest, items[1].filled], ['11:00', '16:00', 30, ['끝']])
  assert.deepEqual(other, [{ text: '냉장고 문 고쳐야 해', title: '냉장고 문 고쳐야 해', day: today, todo: true }])
  assert.deepEqual(read('내일 가스 점검 예약').other, [{ text: '내일 가스 점검 예약', title: '가스 점검 예약', day: '2026-12-29', todo: true }])
})

test('여러 가지를 한 번에 사면 품목마다 나눈다', () => {
  assert.deepEqual(pick('대파 3단 9천 원 두부 한 판에 만 원씩 샀어', 'name', 'unit', 'qty', 'total'),
    [{ name: '대파', unit: '단', qty: 3, total: 9000 }, { name: '두부', unit: '판', qty: 1, total: 10000 }])
  assert.deepEqual(pick('깐 마늘 세 봉 샀어', 'name', 'unit', 'qty', 'total'), [{ name: '깐마늘', unit: '1kg 봉', qty: 3, total: null }])
  assert.deepEqual(pick('양파 2망 한 망에 15,000원에 샀어', 'qty', 'total'), [{ qty: 2, total: 30000 }])
})

test('돈을 먼저 말해도 읽는다', () => {
  assert.deepEqual(pick('3만 원에 양파 두 망 샀어', 'qty', 'total'), [{ qty: 2, total: 30000 }])
})

test('재고', () => {
  assert.deepEqual(pick('식용유 두 통 남았어', 'type', 'name', 'unit', 'qty'), [{ type: 'stock', name: '식용유', unit: '18L 통', qty: 2 }])
  assert.deepEqual(pick('깐마늘 다 떨어졌어', 'name', 'qty'), [{ name: '깐마늘', qty: 0 }])
})

test('매출과 지출, 어제', () => {
  assert.deepEqual(pick('어제 카드 매출 32만 원이고 현금 15만 원', 'type', 'category', 'amount', 'day'),
    [{ type: 'sales', category: 'card', amount: 320000, day: '2026-12-27' }, { type: 'sales', category: 'cash', amount: 150000, day: '2026-12-27' }])
  assert.deepEqual(pick('오늘 매출 50만원', 'category', 'amount'), [{ category: 'other_sales', amount: 500000 }])
  assert.deepEqual(pick('월세 100만 원 냈고 전기세는 23만 원', 'type', 'category', 'amount'),
    [{ type: 'cost', category: 'rent', amount: 1000000 }, { type: 'cost', category: 'utility', amount: 230000 }])
})

test('직원 시간', () => {
  assert.deepEqual(pick('준호 5시부터 11시까지 일했어', 'start', 'end'), [{ start: '17:00', end: '23:00' }])
  assert.deepEqual(pick('민수 한 시간 늦었어', 'start', 'end'), [{ start: '11:00', end: '16:00' }])
  assert.deepEqual(pick('민수 3시 반에 퇴근했어', 'start', 'end'), [{ start: '10:00', end: '15:30' }])
  assert.deepEqual(pick('준호 출근했어', 'start', 'end', 'filled'), [{ start: '17:00', end: '23:00', filled: ['시작', '끝'] }])
})

test('음성 입력이 틀리게 적은 모양', () => {
  assert.deepEqual(pick('오늘 총 매출 120 만만원 나왔어.', 'amount'), [{ amount: 1200000 }])
  assert.deepEqual(pick('전기세 2십3만 원 나갔어.', 'amount'), [{ amount: 230000 }])
  assert.deepEqual(pick('배달 매출 8만700 원.', 'amount'), [{ amount: 80700 }])
  assert.deepEqual(pick('민수 열1시에 출근했어.', 'start'), [{ start: '11:00' }])
  assert.deepEqual(pick('양파는 이제 한 망밖에 안 남았어', 'name', 'qty'), [{ name: '양파', qty: 1 }])
  assert.deepEqual(pick('민수 셋시 반에 갔어.', 'end'), [{ end: '15:30' }])
  assert.deepEqual(pick('민수 여한시에 출근했어.', 'start', 'end'), [{ start: '', end: '' }]) // '여한시'를 1시로 읽지 않고 비워 둔다
  assert.deepEqual(pick('식용유 2통 남 았어 식용유 2통 남았어', 'qty'), [{ qty: 2 }])
})

test('고쳐 말하면 마지막 값을 쓴다', () => {
  assert.deepEqual(pick('갈치 다섯 마리 십만 원 줬어. 아니, 십오만 원이야. 샀어', 'qty', 'total'), [{ qty: 5, total: 150000 }])
  assert.deepEqual(pick('소주 남은 거 열두 병 아니 열한 병이다', 'name', 'qty'), [{ name: '소주', qty: 11 }])
  assert.deepEqual(pick('민수 열 시 아니 아홉 시부터 네 시까지', 'start', 'end'), [{ start: '09:00', end: '16:00' }])
  assert.deepEqual(pick('월세 이백오십 아니 이백칠십 아 맞다 이백칠십만원 이체했어', 'amount'), [{ amount: 2700000 }])
  assert.equal(moneyValue('이백칠십 이백칠십만'), 2700000)
  assert.equal(read('카드 25만 원 아니 카드 26만 원').corrected, true)
  assert.equal(read('카드 25만 원').corrected, false)
})

test('평소 말투의 매출과 지출', () => {
  assert.deepEqual(pick('카드 이십칠만이천 원 들어왔고 현금은 팔만오천', 'category', 'amount'), [{ category: 'card', amount: 272000 }, { category: 'cash', amount: 85000 }])
  assert.deepEqual(pick('전기세 이번 달 한 육십이만 원 나왔어', 'category', 'amount'), [{ category: 'utility', amount: 620000 }])
  assert.deepEqual(pick('어제 상품권으로 오만 원 받았어', 'category', 'amount'), [{ category: 'other_sales', amount: 50000 }])
  assert.deepEqual(pick('알바비 민수 주급 칠십만 원 줬어', 'type', 'category', 'amount'), [{ type: 'cost', category: 'labor', amount: 700000 }])
  assert.deepEqual(pick('육십 몇만 원은 찍었겠지 배달', 'amount'), [])
})

test('하나 값으로 말한 것과 따로 말한 값', () => {
  assert.deepEqual(pick('계란 한 판에 오천 원씩 세 판 샀어', 'qty', 'total'), [{ qty: 3, total: 15000 }])
  assert.deepEqual(pick('두부 세 모 샀어, 모당 삼천 원씩', 'qty', 'total'), [{ qty: 3, total: 9000 }])
  assert.deepEqual(pick('소주 열두 병 샀고요, 총 사십팔만 원 드렸어요', 'qty', 'total'), [{ qty: 12, total: 480000 }])
  assert.deepEqual(pick('주전자 칠천 원짜리 두 개 샀어', 'name', 'qty', 'total'), [{ name: '주전자', qty: 2, total: 14000 }])
})

test('이름 없이 이어 말한 시간과 앞으로의 일', () => {
  assert.deepEqual(pick('민수 어제 몇 시부터 일했지? 아, 열한 시부터 다섯 시까지 했어', 'start', 'end'), [{ start: '11:00', end: '17:00' }])
  assert.deepEqual(pick('준호는 여섯 시에 와서 열두 시 반에 가', 'start', 'end'), [{ start: '18:00', end: '00:30' }])
  assert.deepEqual(read('내일 준호한테 세 시까지 와 달라고 해야 해').items, [])
})

test('애매하거나 아직 안 한 일은 지어내지 않는다', () => {
  for (const text of ['민수 오늘 안 나왔어', '내일 양파 두 망 사야 해', '손님이 두 명 왔어', '냉장고 2개가 이상해', '민수 시급 올려 줘']) {
    assert.deepEqual(read(text).items, [], text)
  }
})
