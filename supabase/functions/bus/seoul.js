// 서울 버스(ws.bus.go.kr)의 답을 국토교통부 자료와 같은 모양으로 바꾼다. 서울은 국토교통부 자료에 없다
import { metersBetween, placed, text } from './logic.js'

export const SEOUL = '11' // 우리가 붙인 도시 번호. 국토교통부 목록에는 없는 번호다
const SAME_STOP = 25 // 경기, 인천 자료에도 있는 정류장은 이만큼(m) 안에 있다

/** 서울이거나 서울에 붙은 곳인지. 서울 정류장 자료는 이 안에서만 묻는다 */
export const nearSeoul = ({ lat, lng }) => lat > 37.41 && lat < 37.72 && lng > 126.73 && lng < 127.28

export function readSeoul(body) {
  const code = String(body?.msgHeader?.headerCd ?? '')
  if (code !== '0' && code !== '4') { // 4는 결과가 없다는 뜻이다
    throw new Error(`서울 버스 API 오류 ${code || '형식 다름'} ${body?.msgHeader?.headerMsg ?? ''}`.trim())
  }
  return body.msgBody?.itemList ?? []
}

const spot = (row) => ({ lat: Number(row.gpsY ?? row.tmY), lng: Number(row.gpsX ?? row.tmX) })

/** 번호(arsId)가 0이거나 이름에 (가상)이 붙은 곳은 손님이 타지 않는 정류장이다 */
export const toSeoulStops = (rows, store) => rows
  .map((row) => ({ city: SEOUL, id: text(row.arsId), name: text(row.stationNm), number: text(row.arsId), ...spot(row) }))
  .filter((stop) => stop.name && !stop.name.includes('(가상)') && /^\d{5}$/.test(stop.id ?? '') && placed(stop))
  .map((stop) => ({ ...stop, meters: Math.round(metersBetween(store, stop)) }))

/** 서울 자료에 이미 있는 정류장은 서울 것만 남기고 가까운 순서로 */
export const joinStops = (seoul, others, most = 6) =>
  [...seoul, ...others.filter((stop) => !seoul.some((s) => metersBetween(s, stop) < SAME_STOP))]
    .sort((a, b) => a.meters - b.meters).slice(0, most)

const KINDS = { 1: '공항버스', 2: '마을버스', 3: '간선버스', 4: '지선버스', 5: '순환버스', 6: '광역버스', 7: '인천버스', 8: '경기버스' }

/** 한 노선에 다음 두 대까지 온다. 아직 떠나지 않았거나 끝난 버스는 뺀다 */
export function toSeoulArrivals(rows) {
  return rows.flatMap((row) => [1, 2].map((n) => {
    const message = String(row[`arrmsg${n}`] ?? '')
    const soon = message.includes('곧 도착')
    const [, minutes = 0, seconds] = message.match(/(?:(\d+)분)?\s*(?:(\d+)초)?\s*후/) ?? []
    return {
      route: text(row.busRouteId), number: text(row.rtNm ?? row.busRouteAbrv), kind: KINDS[row.routeType] ?? null,
      seconds: soon ? 0 : message.includes('후') ? Number(minutes) * 60 + Number(seconds ?? 0) : NaN,
      stops: Number(message.match(/(\d+)번째 전/)?.[1] ?? 0), low: String(row[`busType${n}`]) === '1',
    }
  })).filter((bus) => bus.route && bus.number && Number.isFinite(bus.seconds)).sort((a, b) => a.seconds - b.seconds)
}

export const toSeoulBuses = (rows) => rows
  .map((row) => ({ id: text(row.vehId), order: Number(row.sectOrd), stop: null, ...spot(row) }))
  .filter((bus) => bus.id && placed(bus))
