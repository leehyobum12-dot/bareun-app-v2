import assert from 'node:assert/strict'
import { test } from 'node:test'
import { joinStops, nearSeoul, readSeoul, toSeoulArrivals, toSeoulBuses, toSeoulStops } from './seoul.js'

const body = (code, itemList) => ({ msgHeader: { headerCd: code, headerMsg: 'x' }, msgBody: { itemList } })

test('답이 없는 것과 오류를 가른다', () => {
  assert.deepEqual(readSeoul(body('4', null)), [])
  assert.throws(() => readSeoul(body('7', null)), /서울 버스 API 오류 7/)
  assert.throws(() => readSeoul({}), /형식 다름/)
})

test('가상 정류장은 빼고, 두 자료에 다 있는 정류장은 서울 것만 남긴다', () => {
  const store = { lat: 37.5665, lng: 126.978 }
  assert.ok(nearSeoul(store) && !nearSeoul({ lat: 33.5, lng: 126.5 }))
  const seoul = toSeoulStops([{ arsId: '02286', stationNm: '시청', gpsX: '126.979', gpsY: '37.5665' }, { arsId: '0', stationNm: '차고지', gpsX: '126.978', gpsY: '37.5665' }, { arsId: '14900', stationNm: '마포대교북단(가상)', gpsX: '126.978', gpsY: '37.5665' }], store)
  assert.deepEqual(seoul.map((s) => [s.city, s.id, s.meters]), [['11', '02286', 88]])
  const other = (id, lng) => ({ city: '31100', id, lat: 37.5665, lng, meters: 0 })
  assert.deepEqual(joinStops(seoul, [other('GG1', 126.97901), other('GG2', 126.975)]).map((s) => s.id), ['GG2', '02286'])
})

test('도착 문구를 초로 읽고, 떠나지 않은 버스는 뺀다', () => {
  const rows = [
    { busRouteId: '100100112', rtNm: '721', routeType: '3', arrmsg1: '3분12초후[2번째 전]', arrmsg2: '출발대기', busType1: '1' },
    { busRouteId: '1', rtNm: '종로09', routeType: '2', arrmsg1: '곧 도착', arrmsg2: '10분후[8번째 전]' },
    { busRouteId: '2', rtNm: '150', arrmsg1: '운행종료', arrmsg2: '운행종료' },
  ]
  assert.deepEqual(toSeoulArrivals(rows).map((b) => [b.number, b.seconds, b.stops, b.low]), [['종로09', 0, 0, false], ['721', 192, 2, true], ['종로09', 600, 8, false]])
  assert.equal(toSeoulBuses([{ vehId: '1', gpsX: '127.0', gpsY: '37.5', sectOrd: '4' }]).length, 1)
})
