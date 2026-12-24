// 실행: node --test src/domains/picks/lib/picks.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ballotPath, countVotes, isPickId, readStoreIds } from './ballot.js'
import { draw, isDrawable } from './draw.js'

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

test('링크에서 식당 번호를 읽고, 잘린 링크는 거른다', () => {
  const id = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'
  assert.deepEqual(readStoreIds(new URL(ballotPath(id, [12, 55]), 'https://a.b').hash), [12, 55])
  for (const hash of ['', '#', '#12', '#12.', '#12.12', '#1.2.3.4.5.6', '#1.a', '#0.1']) assert.equal(readStoreIds(hash), null, hash)
  assert.ok(isPickId(id) && !isPickId(id.slice(1)) && !isPickId(undefined))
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
