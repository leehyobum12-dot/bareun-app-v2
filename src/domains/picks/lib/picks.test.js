// 실행: node --test src/domains/picks/lib/picks.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ballotPath, ballotRegions, countVotes, isPickId, readBallotHash, regionCode, regionCodes } from './ballot.js'
import { PROVINCES } from '../../restaurant/lib/regions.js'
import { draw, isDrawable } from './draw.js'
import { menuPath, readMenuHash, spinPath } from './menu.js'

const store = (id, lat = 33.5, kind = 'rice') => ({ id, lat, lng: 126.5, kind })
const run = (over) => draw({ pool: [], slots: [], seen: new Set(), kindOf: (s) => s.kind, random: () => 0, ...over }).map((s) => s.id)

test('세 곳을 겹치지 않게 고르고, 모자라면 있는 만큼만 준다', () => {
  assert.deepEqual(run({ pool: [1, 2, 3, 4].map((id) => store(id)) }), [1, 2, 3])
  assert.deepEqual(run({ pool: [store(1), store(2)] }), [1, 2])
  assert.deepEqual(run({}), [])
})

test('고정한 곳은 제자리에 두고, 이미 나온 곳은 남은 곳이 없을 때만 다시 나온다', () => {
  const pool = [1, 2, 3, 4, 5].map((id) => store(id))
  assert.deepEqual(run({ pool, slots: [null, store(2), null], seen: new Set([1, 2, 3]) }), [4, 2, 5])
  assert.deepEqual(run({ pool, slots: [null, store(2), null], seen: new Set([1, 2, 3, 4]) }), [5, 2, 1])
  assert.deepEqual(run({ pool, slots: [store(1), store(2), store(3), null] }), [1, 2, 3, 4])
})

test('가까운 곳과 다른 음식을 먼저 고른다', () => {
  const pool = [store(1), store(2, 33.2), store(3), store(4, 33.51, 'soup'), store(5, 33.2, 'fish')]
  assert.deepEqual(run({ pool }), [1, 4, 3])
})

test('인증이 없거나 나트륨이 높거나 오늘 쉬는 곳은 뽑지 않는다', () => {
  const good = { certs: ['safe_restaurant'], est_sodium_mg: null }
  assert.ok(isDrawable(good) && isDrawable(good, 'hours'))
  assert.ok(!isDrawable({ ...good, certs: ['tourist_info'] }) && !isDrawable({ ...good, est_sodium_mg: 1800 }) && !isDrawable(good, 'closed') && !isDrawable(good, 'sold_out'))
})

test('링크에서 식당 번호와 지역을 읽고, 잘린 링크는 거른다', () => {
  const id = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'
  const read = (path) => readBallotHash(new URL(path, 'https://a.b').hash)
  assert.deepEqual(read(ballotPath(id, [12, 55])), { storeIds: [12, 55], codes: [] })
  assert.deepEqual(read(ballotPath(id, [12, 55], ['0ab1c', 'zzzzz'])), { storeIds: [12, 55], codes: ['0ab1c', 'zzzzz'] })
  for (const hash of ['', '#', '#12', '#12.', '#12.12', '#1.2.3.4.5.6', '#1.a', '#0.1', '#1.2~', '#1.2~abc', '#1.2~0ab1c.', '#1.2~0ab1c~0ab1c']) assert.equal(readBallotHash(hash), null, hash)
  assert.ok(isPickId(id) && !isPickId(id.slice(1)) && !isPickId(undefined))
})

test('고른 식당이 있는 시·군·구만 받고, 옛 링크는 제주에서 찾는다', () => {
  const index = [['부산광역시', '중구'], ['부산광역시', '해운대구'], ['서울특별시', '중구'], ['제주특별자치도', '제주시']].map(([province, sigungu]) => ({ province, sigungu, count: 1 }))
  const codes = regionCodes([index[1], index[0], index[1], { id: 1 }])
  assert.equal(codes.length, 2)
  assert.deepEqual(ballotRegions(codes, index), [{ province: '부산광역시', sigungu: '중구' }, { province: '부산광역시', sigungu: '해운대구' }])
  assert.deepEqual(ballotRegions([], undefined), [{ province: '제주특별자치도', sigungu: null }])
  // 시·도마다 있는 흔한 이름끼리 값이 겹치지 않는다
  const all = Object.keys(PROVINCES).flatMap((province) => ['중구', '동구', '서구', '남구', '북구', '강서구', '고성군', '해운대구', '수원시 장안구', '제주시'].map((sigungu) => regionCode({ province, sigungu })))
  assert.equal(new Set(all).size, all.length)
})

test('표를 세고, 혼자 가장 많을 때만 앞선 곳을 알린다', () => {
  const vote = (choices, name = '') => ({ choices, name })
  const { rows, top } = countVotes([vote([1, 2], '민지'), vote([2])], 3)
  assert.deepEqual(rows, [{ count: 1, names: ['민지'], unnamed: 0 }, { count: 2, names: ['민지'], unnamed: 1 }, { count: 0, names: [], unnamed: 0 }])
  assert.equal(top, 1)
  assert.equal(countVotes([vote([1]), vote([2])], 2).top, -1)
  assert.equal(countVotes([vote([1])], 2).top, -1)
  assert.equal(countVotes([], 2).top, -1)
})

test('메뉴 투표 링크에서 음식을 읽고, 잘리거나 모르는 음식이 있으면 거른다', () => {
  const read = (path) => readMenuHash(new URL(path, 'https://a.b').hash)
  assert.deepEqual(read(menuPath('x', ['rice', 'soup'])), ['rice', 'soup'])
  for (const hash of ['', '#', '#rice', '#rice.', '#rice.rice', '#rice.sou', '#rice.soup.meat.fish.jajang.sushi']) assert.equal(readMenuHash(hash), null, hash)
})

test('돌리기는 고른 음식 안에서 고르게 나오고, 같은 음식에 잇달아 머물지 않는다', () => {
  for (const dishes of [['a', 'b'], ['a', 'b', 'c'], [...'abcdefghij']]) {
    dishes.forEach((dish, i) => {
      const path = spinPath(dishes, () => (i + 0.5) / dishes.length)
      assert.equal(path.at(-1), dish)
      assert.ok(path.every((d, n) => dishes.includes(d) && d !== path[n - 1]))
    })
  }
})
