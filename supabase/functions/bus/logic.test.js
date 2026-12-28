import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Cache, fromApp, readRequest, readRows, toArrivals, toBuses, toStops } from './logic.js'

const answer = (item) => ({ response: { header: { resultCode: '00', resultMsg: 'OK' }, body: { items: item === '' ? '' : { item } } } })

test('아는 요청만 받는다', () => {
  assert.deepEqual(readRequest({ action: 'stops', store: 3, lat: 33 }), { action: 'stops', store: 3 }) // 위치를 보내도 쓰지 않는다
  assert.deepEqual(readRequest({ action: 'arrivals', city: '39', stop: 'JEB405000167' }), { action: 'arrivals', city: '39', stop: 'JEB405000167' })
  for (const bad of [null, {}, { action: 'stops', store: '3' }, { action: 'arrivals', city: '39&x=1', stop: 'A' }, { action: 'buses', city: '39', route: '../x' }]) {
    assert.equal(readRequest(bad), null)
  }
})

test('우리 앱의 주소만 받는다', () => {
  for (const ok of ['https://www.bareun-restaurant.shop', 'capacitor://localhost', 'https://40f9c090-bareun-app-v2.leehyobum12.workers.dev']) assert.ok(fromApp(ok), ok)
  for (const no of ['', 'https://bareun-restaurant.shop.example.com', 'https://x.workers.dev']) assert.ok(!fromApp(no), no)
})

test('여러 줄, 한 줄, 빈 답, 오류 답을 읽는다', () => {
  assert.equal(readRows(answer([{}, {}])).length, 2)
  assert.equal(readRows(answer({ a: 1 })).length, 1)
  assert.equal(readRows(answer('')).length, 0)
  assert.throws(() => readRows({ response: { header: { resultCode: '30', resultMsg: 'KEY' } } }), /30 KEY/)
  assert.throws(() => readRows({}), /형식 다름/)
})

test('정류장은 가까운 순서로, 자리가 잘못된 것은 뺀다', () => {
  const stop = (nodeid, gpslati, gpslong) => ({ citycode: 39, nodeid, nodenm: nodeid, nodeno: 1, gpslati, gpslong })
  const stops = toStops([stop('B', 33.502, 126.53), stop('A', 33.5005, 126.53), stop('C', 0, 0)], { lat: 33.5, lng: 126.53 })
  assert.deepEqual(stops.map((s) => [s.id, s.city, s.meters]), [['A', '39', 56], ['B', '39', 222]])
})

test('버스는 먼저 오는 순서로 보인다', () => {
  const rows = [{ routeid: 'R2', routeno: 360, arrtime: 500, arrprevstationcnt: 4 }, { routeid: 'R1', routeno: '201', arrtime: 90, arrprevstationcnt: 1, vehicletp: '저상버스' }, { routeid: 'R3', routeno: 1 }]
  assert.deepEqual(toArrivals(rows).map((b) => [b.number, b.seconds, b.low]), [['201', 90, true], ['360', 500, false]])
  assert.equal(toBuses([{ vehicleno: '제주79자1', gpslati: 33.5, gpslong: 126.5, nodeord: 3, nodenm: '시청' }, { vehicleno: 'x', gpslati: 0, gpslong: 0 }]).length, 1)
})

test('같은 물음은 잠깐 기억하고 실패는 다시 묻는다', async () => {
  let time = 0
  let asked = 0
  const cache = new Cache(2, () => time)
  const load = async () => ++asked
  await Promise.all([cache.get('a', 20, load), cache.get('a', 20, load)])
  assert.equal(asked, 1)
  time = 21_000
  assert.equal(await cache.get('a', 20, load), 2)
  await assert.rejects(cache.get('b', 20, async () => { throw new Error('x') }))
  assert.equal(await cache.get('b', 20, load), 3)
})
