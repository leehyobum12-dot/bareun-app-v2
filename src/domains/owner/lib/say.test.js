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

test('애매하거나 아직 안 한 일은 지어내지 않는다', () => {
  for (const text of ['민수 오늘 안 나왔어', '내일 양파 두 망 사야 해', '손님이 두 명 왔어', '냉장고 2개가 이상해', '민수 시급 올려 줘']) {
    assert.deepEqual(read(text).items, [], text)
  }
})
