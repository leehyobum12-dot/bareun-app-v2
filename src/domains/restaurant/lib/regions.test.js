// node --test src/domains/restaurant/lib/regions.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { covers, findRegions, groupByProvince, regionAt, regionParts, regionsAround } from './regions.js'

const region = (province, sigungu, south, north, west, east, count = 10) => ({ province, sigungu, south, north, west, east, count })
// 운영 DB의 제주 두 시와, 붙어 있는 부산 세 구, 멀리 떨어진 강원 고성군
const JEJU = region('제주특별자치도', '제주시', 33.2964, 33.9637, 126.1789, 126.957, 930)
const SEOGWIPO = region('제주특별자치도', '서귀포시', 33.2074, 33.4765, 126.1751, 126.9358, 433)
const HAEUNDAE = region('부산광역시', '해운대구', 35.155, 35.235, 129.11, 129.2)
const SUYEONG = region('부산광역시', '수영구', 35.14, 35.185, 129.095, 129.13)
const SAHA = region('부산광역시', '사하구', 35.05, 35.115, 128.95, 129.01)
const GOSEONG = region('강원특별자치도', '고성군', 38.25, 38.55, 128.3, 128.55)
const NO_SPOT = { ...region('경상남도', '고성군', null, null, null, null), count: 1 }
const ALL = [GOSEONG, NO_SPOT, SAHA, SUYEONG, HAEUNDAE, SEOGWIPO, JEJU]
const names = (list) => list.map((r) => r.sigungu).sort()

test('이름이 겹칠 수 있는 구와 군에만 시·도를 붙인다', () => {
  assert.deepEqual(regionParts(HAEUNDAE), ['부산', '해운대구'])
  assert.deepEqual(regionParts(JEJU), ['제주시'])
  assert.deepEqual(regionParts({ province: '경기도', sigungu: '수원시 장안구' }), ['수원시 장안구'])
  assert.deepEqual(regionParts({ province: '세종특별자치시', sigungu: '세종특별자치시' }), ['세종'])
  assert.deepEqual(regionParts(GOSEONG), ['강원', '고성군'])
  assert.deepEqual(regionParts({ province: '부산광역시', sigungu: null }), ['부산'])
})

test('시·도로 묶고 정한 순서로 놓는다', () => {
  const groups = groupByProvince(ALL)
  assert.deepEqual(groups.map((g) => g.province), ['부산광역시', '강원특별자치도', '경상남도', '제주특별자치도'])
  assert.equal(groups.at(-1).count, 1363)
})

test('지역 이름으로 찾는다', () => {
  assert.deepEqual(names(findRegions(ALL, '부산 해운대')), ['해운대구'])
  assert.deepEqual(names(findRegions(ALL, '고성')), ['고성군', '고성군'])
  assert.deepEqual(findRegions(ALL, '강원 해운대'), [])
  assert.deepEqual(findRegions(ALL, '  '), [])
})

test('있는 곳의 시·군·구를 고른다', () => {
  assert.equal(regionAt(ALL, [33.25, 126.41]).sigungu, '서귀포시') // 중문
  assert.equal(regionAt(ALL, [33.49, 126.53]).sigungu, '제주시')
  assert.equal(regionAt(ALL, [37.57, 126.98], 3000), null) // 식당이 아직 없는 서울
  assert.equal(regionAt(ALL, [35.245, 129.16]), null)
  assert.equal(regionAt(ALL, [35.245, 129.16], 3000).sigungu, '해운대구') // 식당이 있는 범위 바로 밖
})

test('가까운 이웃까지 받고 먼 곳은 받지 않는다', () => {
  assert.deepEqual(names(regionsAround(ALL, [35.163, 129.16], 3000)), ['수영구', '해운대구'])
  assert.deepEqual(names(regionsAround(ALL, [33.25, 126.41], 3000)), ['서귀포시', '제주시'])
  assert.deepEqual(regionsAround(ALL, [37.57, 126.98], 10000), [])
})

test('같은 시·군·구 안에서는 어디에 있어도 요청이 같다', () => {
  const spots = [[35.158, 129.15], [35.2, 129.18], [35.23, 129.12], [35.163, 129.198]]
  const asked = spots.map((s) => JSON.stringify(regionsAround(ALL, s, 3000)))
  assert.equal(new Set(asked).size, 1)
})

test('반경 안의 식당이 있는 지역은 빠지지 않는다', () => {
  // 부산 앞바다부터 내륙까지 훑으며, 원에 닿는 범위의 지역이 모두 들어 있는지 본다
  for (let lat = 35.02; lat < 35.27; lat += 0.007) {
    for (let lng = 128.9; lng < 129.25; lng += 0.007) {
      const got = regionsAround(ALL, [lat, lng], 3000)
      for (const r of ALL) if (regionAt([r], [lat, lng], 3000)) assert.ok(covers(got, r), `${lat} ${lng} ${r.sigungu}`)
    }
  }
})

test('받은 지역인지 안다', () => {
  assert.ok(covers([{ province: '부산광역시', sigungu: null }], HAEUNDAE))
  assert.ok(!covers([{ province: '부산광역시', sigungu: '수영구' }], HAEUNDAE))
  assert.ok(!covers([{ province: '강원특별자치도', sigungu: '고성군' }], NO_SPOT))
})

test('화면 언어의 이름과 흔히 부르는 곳으로도 찾는다', () => {
  const regions = [{ province: '서울특별시', sigungu: '중구' }, { province: '서울특별시', sigungu: '강남구' }]
  const label = (r) => (r.sigungu === '중구' ? 'Seoul Jung-gu' : 'Seoul Gangnam-gu')
  assert.deepEqual(findRegions(regions, 'Gangnam', label), [regions[1]])
  assert.deepEqual(findRegions(regions, 'myeong-dong', label), [regions[0]])
  assert.deepEqual(findRegions(regions, '명동', label), [regions[0]])
})
