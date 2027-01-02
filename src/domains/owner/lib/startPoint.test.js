// node --test src/domains/owner/lib/startPoint.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseRoad, pickStart, regionsOf } from './startPoint.js'

const at = (road_name, emd, lat, lng) => ({ road_name: `제주특별자치도 제주시 ${road_name}`, emd, lat, lng })
const stores = [
  at('광양9길 30', '이도이동', 33.5, 126.53),
  at('광양9길 12-1 1층', '이도이동', 33.499, 126.531),
  at('광양로 10', '이도일동', 33.51, 126.52),
  at('애월읍 애월로1길 5', '애월읍', 33.46, 126.31),
]

test('주소의 시·도와 시·군·구로 지역을 찾는다', () => {
  const regions = [['서울특별시', '중구'], ['부산광역시', '중구'], ['충청북도', '청주시 상당구'], ['전남광주통합특별시', '북구'], ['대구광역시', '북구'], ['경기도', '광주시']]
    .map(([province, sigungu]) => ({ province, sigungu }))
  const find = (address, city) => regionsOf(regions, address, city).map((r) => `${r.province} ${r.sigungu}`)
  assert.deepEqual(find('부산 중구 중앙대로 1', '중구'), ['부산광역시 중구'])
  assert.deepEqual(find('충북 청주시 상당구 상당로 1', '청주시 상당구'), ['충청북도 청주시 상당구'])
  assert.deepEqual(find('광주 북구 용봉로 1', '북구'), ['전남광주통합특별시 북구'])
  assert.deepEqual(find('경기 광주시 경안로 1', '광주시'), ['경기도 광주시'])
  assert.deepEqual(find('', '중구'), ['서울특별시 중구', '부산광역시 중구']) // 시·도를 모르면 이름이 같은 곳 모두
  assert.deepEqual(find('경기 가평군 가평읍 1', '가평군'), [])
})
test('길 이름과 건물 번호를 읽는다', () => {
  assert.deepEqual(parseRoad('제주특별자치도 제주시 애월읍 애월로1길 5-2'), { road: '애월로1길', number: 5 })
  assert.deepEqual(parseRoad('제주시 중앙로 지하 60'), { road: '중앙로', number: 60 })
  assert.equal(parseRoad('제주시 이도이동 1176-1'), null)
})
test('같은 길에서 번호가 가장 가까운 식당에서 시작한다', () => {
  assert.deepEqual(pickStart(stores, '제주특별자치도 제주시 광양9길 10', '이도이동'), { lat: 33.499, lng: 126.531, precision: 'road' })
})
test('비슷한 이름의 다른 길로 가지 않고 동네를 보여 준다', () => {
  assert.equal(pickStart(stores, '제주시 광양2길 10', '이도일동').precision, 'area')
})
test('모르는 동네면 시를, 식당이 없는 지역이면 아무것도 고르지 않는다', () => {
  assert.equal(pickStart(stores, '제주시 추자면 추자로 1', '추자면').precision, 'city')
  assert.equal(pickStart([], '부산광역시 중구 중앙대로 1', '중앙동'), null)
})
