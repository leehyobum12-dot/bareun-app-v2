// 국토교통부(TAGO) 버스 자료의 답을 앱이 쓰는 모양으로 바꾼다

/** 앱이 보낸 요청을 확인한다. 알 수 없는 것이면 null */
export function readRequest(body) {
  const { action, store, city, stop, route } = body ?? {}
  const id = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(value)
  const code = typeof city === 'string' && /^\d{2,6}$/.test(city)
  if (action === 'cities') return { action }
  if (action === 'stops' && Number.isSafeInteger(store) && store > 0) return { action, store }
  if (action === 'arrivals' && code && id(stop)) return { action, city, stop }
  if (action === 'buses' && code && id(route)) return { action, city, route }
  return null
}

/** 우리 앱에서 온 요청인지. 주소를 늘리면 supabase/sql/abuse_limits.sql의 목록과 함께 고친다 */
export const fromApp = (origin) => [
  'https://bareun-restaurant.shop', 'https://www.bareun-restaurant.shop',
  'https://localhost', 'capacitor://localhost', // 안드로이드, 아이폰 앱
  'http://localhost:5173', 'http://localhost:4173', // 개발
].includes(origin) || /^https:\/\/bareun-[a-z0-9-]+-bateam\.vercel\.app$/.test(origin) || /^https:\/\/([a-z0-9-]+-)?bareun-app-v2\.leehyobum12\.workers\.dev$/.test(origin)

/** 답에서 줄 목록을 꺼낸다. 한 줄이면 목록이 아니라 하나로, 없으면 빈 글자로 온다. 오류 답이면 멈춘다 */
export function readRows(body) {
  const { header, body: page } = body?.response ?? {}
  if (!header || !['0', '00'].includes(String(header.resultCode))) {
    throw new Error(`버스 API 오류 ${header?.resultCode ?? '형식 다름'} ${header?.resultMsg ?? ''}`.trim())
  }
  const item = page?.items?.item
  return Array.isArray(item) ? item : item ? [item] : []
}

export const text = (value) => (value === undefined || value === null || value === '' ? null : String(value).trim())
const spot = (row) => ({ lat: Number(row.gpslati), lng: Number(row.gpslong) })
export const placed = ({ lat, lng }) => lat > 32 && lat < 39.5 && lng > 124 && lng < 132.5 // 우리나라 밖(0, 0)은 잘못 적힌 값이다

/** 두 곳 사이의 거리(m). 가까운 곳만 재므로 평면으로 셈한다 */
export function metersBetween(a, b) {
  const x = (b.lng - a.lng) * Math.cos(((a.lat + b.lat) * Math.PI) / 360)
  return Math.hypot(x, b.lat - a.lat) * 111195
}

/** 가게에서 가까운 순서로 정류장. 같은 정류장이 두 도시 이름으로 올 때도 있어 도시까지 함께 적는다 */
export function toStops(rows, store, most = 6) {
  return rows.map((row) => ({ city: text(row.citycode), id: text(row.nodeid), name: text(row.nodenm), number: text(row.nodeno), ...spot(row) }))
    .filter((stop) => stop.city && stop.id && stop.name && placed(stop))
    .map((stop) => ({ ...stop, meters: Math.round(metersBetween(store, stop)) }))
    .sort((a, b) => a.meters - b.meters).slice(0, most)
}

/** 먼저 오는 순서로 도착할 버스. seconds: 남은 시간, stops: 남은 정류장 수 */
export function toArrivals(rows) {
  return rows.map((row) => ({
    route: text(row.routeid), number: text(row.routeno), kind: text(row.routetp),
    seconds: Number(row.arrtime), stops: Number(row.arrprevstationcnt), low: /저상/.test(row.vehicletp ?? ''),
  })).filter((bus) => bus.route && bus.number && Number.isFinite(bus.seconds) && bus.seconds >= 0)
    .sort((a, b) => a.seconds - b.seconds)
}

/** 노선 위를 다니는 버스. 차 번호는 화면에서 같은 버스를 이어 움직이는 데 쓴다 */
export function toBuses(rows) {
  return rows.map((row) => ({ id: text(row.vehicleno), order: Number(row.nodeord), stop: text(row.nodenm), ...spot(row) }))
    .filter((bus) => bus.id && placed(bus))
}

export const toCities = (rows) => rows.map((row) => ({ code: text(row.citycode), name: text(row.cityname) })).filter((c) => c.code && c.name)

/** 잠깐 기억해 두는 답. 같은 정류장을 여러 손님이 봐도 한 번만 묻는다 */
export class Cache {
  #kept = new Map()
  constructor(most = 500, now = Date.now) { this.most = most; this.now = now }
  async get(key, seconds, load) {
    const kept = this.#kept.get(key)
    if (kept && kept.until > this.now()) return kept.value
    const value = load()
    this.#kept.delete(key)
    this.#kept.set(key, { value, until: this.now() + seconds * 1000 })
    if (this.#kept.size > this.most) this.#kept.delete(this.#kept.keys().next().value)
    try { return await value } catch (error) {
      if (this.#kept.get(key)?.value === value) this.#kept.delete(key) // 실패는 기억하지 않는다
      throw error
    }
  }
}
