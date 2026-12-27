// node --test src/domains/owner/lib/storeSearch.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { areasOf, findStores, inArea, similarStores, suggestStores } from './storeSearch.js'

const store = (store_name, road, lot = '') => ({ store_name, road_name: `제주특별자치도 ${road}`, lot_num: lot && `제주특별자치도 ${lot}` })
const stores = [
  store('청아식당', '서귀포시 남원읍 태위로 685 송화식당'),
  store('미향해장국본점', '서귀포시 솜반천로 4', '서귀포시 서홍동 397-111'),
  store('미향해장국 모슬포점', '서귀포시 대정읍 일주서로 2476'),
  store('비비큐(BBQ) 대정점', '서귀포시 대정읍 상모대서로 14'),
  store('송화식당', '제주시 연북로 1'),
]
const names = (list) => list.map((s) => s.store_name)

test('띄어쓰기, 괄호, 대소문자가 달라도 찾는다', () => {
  assert.deepEqual(names(findStores(stores, '미향해장국모슬포점')), ['미향해장국 모슬포점'])
  assert.deepEqual(names(findStores(stores, '미향 해장국 본점')), ['미향해장국본점'])
  assert.deepEqual(names(findStores(stores, '비비큐 대정점')), ['비비큐(BBQ) 대정점'])
  assert.deepEqual(names(findStores(stores, 'bbq')), ['비비큐(BBQ) 대정점'])
})
test('도로명과 지번 주소로 찾고, 이름과 섞어 써도 된다', () => {
  assert.deepEqual(names(findStores(stores, '일주서로 2476')), ['미향해장국 모슬포점'])
  assert.deepEqual(names(findStores(stores, '서홍동 397-111')), ['미향해장국본점'])
  assert.deepEqual(names(findStores(stores, '대정읍 미향')), ['미향해장국 모슬포점'])
})
test('이름이 맞는 가게가 주소가 맞는 가게보다 먼저다', () => {
  assert.deepEqual(names(findStores(stores, '송화식당')), ['송화식당', '청아식당'])
})
test('모든 주소에 있는 제주특별자치도로는 찾지 않는다', () => {
  assert.deepEqual(findStores(stores, '특별자치도'), [])
})
test('빈칸이나 문장 부호만 쓰면 아무것도 찾지 않는다', () => {
  assert.deepEqual(findStores(stores, ' () '), [])
})
test('글자가 틀리면 비슷한 이름을 가까운 순서로 준다', () => {
  assert.deepEqual(findStores(stores, '미양해장국본점'), [])
  assert.equal(names(similarStores(stores, '미양해장국본점'))[0], '미향해장국본점')
  assert.deepEqual(similarStores(stores, '스타벅스'), [])
})
test('쓰는 중인 글자가 덜 완성돼도 제안이 끊기지 않는다', () => {
  assert.deepEqual(names(suggestStores(stores, '미향해자')), ['미향해장국 모슬포점', '미향해장국본점'])
  assert.deepEqual(suggestStores(stores, 'ㅁ'), [])
  assert.equal(suggestStores(stores, '점', 2).length, 2)
})
test('지역별로 세고 좁힌다', () => {
  const list = [
    { ...store('가', '제주시 연북로 1'), emd: '연동' },
    { ...store('나', '제주시 애월읍 일주서로 2'), emd: '애월읍' },
    { ...store('다', '서귀포시 대정읍 일주서로 3'), emd: '대정읍' },
    { ...store('라', '제주시 신광로 4'), emd: '연동' },
  ]
  assert.deepEqual(areasOf(list), [
    { district: '제주시', total: 3, places: [['애월읍', 1], ['연동', 2]] },
    { district: '서귀포시', total: 1, places: [['대정읍', 1]] },
  ])
  assert.deepEqual(names(inArea(list, '제주시')), ['가', '나', '라'])
  assert.deepEqual(names(inArea(list, '제주시 연동')), ['가', '라'])
  assert.equal(inArea(list, null).length, 4)
})
