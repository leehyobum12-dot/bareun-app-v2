// supabase/functions/bus/index.ts — 가게 근처 정류장, 곧 올 버스, 버스가 있는 자리
//
// 손님 위치는 받지 않는다. 가게 번호를 받아 DB에 있는 가게 자리로 정류장을 찾는다.
// 자료: 공공데이터포털 국토교통부(TAGO) 15098534 정류소, 15098530 도착, 15098533 위치 (무료, 이용허락 제한 없음)
//       서울은 서울특별시 15000303 정류소, 15000332 위치 (무료, 출처표시)
//       서울 자료는 우리나라 밖에서 부르면 답하지 않는다. 앱이 서울 리전(ap-northeast-2)을 골라 부른다
// 필요한 비밀 값: DATA_GO_KR_KEY (market-prices와 같은 것)
import { createClient } from '@supabase/supabase-js'
import { plainKey, reasonOf } from '../_shared/publicData.js'
import { Cache, fromApp, readRequest, readRows, toArrivals, toBuses, toCities, toStops } from './logic.js'
import { joinStops, nearSeoul, readSeoul, SEOUL, toSeoulArrivals, toSeoulBuses, toSeoulStops } from './seoul.js'

const API = 'https://apis.data.go.kr/1613000'
const SEOUL_API = 'http://ws.bus.go.kr/api/rest' // 공공데이터포털이 안내하는 주소가 http뿐이다
const DAY = 86_400
const SOON = 20 // 도착 시간과 버스 자리를 다시 묻는 간격(초)

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-region',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

const cache = new Cache()
const key = plainKey(Deno.env.get('DATA_GO_KR_KEY'))
// fetch가 낸 오류에는 주소와 함께 인증키가 들어 있을 수 있어 가린다
const hide = (text: string) => (key ? text.replaceAll(key, '***').replaceAll(encodeURIComponent(key), '***') : text)

async function call(address: string, params: Record<string, string>) {
  const res = await fetch(`${address}?${new URLSearchParams({ serviceKey: key, ...params })}`, { signal: AbortSignal.timeout(8_000) })
  const text = await res.text()
  try { return JSON.parse(text) } catch { throw new Error(`버스 API HTTP ${res.status} ${reasonOf(text)}`) }
}
const ask = (path: string, params: Record<string, string>) => {
  const once = async () => readRows(await call(`${API}/${path}`, { _type: 'json', numOfRows: '100', pageNo: '1', ...params }))
  return once().catch(async (error) => { // 붐빌 때 '가용한 세션이 없다'(99)고 답한다. 잠깐 뒤에 한 번만 다시 묻는다
    if (!/오류 99/.test(error.message)) throw error
    await new Promise((done) => setTimeout(done, 700))
    return once()
  })
}
const askSeoul = async (path: string, params: Record<string, string>) =>
  readSeoul(await call(`${SEOUL_API}/${path}`, { resultType: 'json', ...params }))

type Place = { lat: number; lng: number }

/** 서울 안팎에서는 두 자료를 함께 본다. 경기, 인천 쪽이 답하지 않아도 서울 정류장은 보여 준다 */
async function stopsNear(place: Place) {
  const others = ask('BusSttnInfoInqireService/getCrdntPrxmtSttnList', { gpsLati: String(place.lat), gpsLong: String(place.lng) }).then((rows) => toStops(rows, place))
  if (!nearSeoul(place)) return await others
  const seoul = askSeoul('stationinfo/getStationByPos', { tmX: String(place.lng), tmY: String(place.lat), radius: '500' }).then((rows) => toSeoulStops(rows, place))
  const [a, b] = await Promise.allSettled([seoul, others])
  for (const result of [a, b]) if (result.status === 'rejected') console.error('[bus]', hide(String(result.reason?.message ?? 'error')))
  if (a.status === 'rejected') throw a.reason // 서울 정류장이 빠진 목록을 하루 동안 기억하지 않게 한다
  return joinStops(a.value, b.status === 'fulfilled' ? b.value : [])
}

async function placeOf(store: number): Promise<Place | null> {
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await client.from('restaurants').select('lat, lng').eq('id', store).eq('is_verified', true).eq('is_closed', false).maybeSingle()
  if (error) throw new Error(error.message)
  return data?.lat && data?.lng ? { lat: Number(data.lat), lng: Number(data.lng) } : null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  if (!fromApp(req.headers.get('origin') ?? '')) return json({ error: 'forbidden' }, 403)
  try {
    if (!key) throw new Error('DATA_GO_KR_KEY가 없습니다')
    const wanted = readRequest(await req.json().catch(() => null))
    if (!wanted) return json({ error: 'bad_request' }, 400)

    if (wanted.action === 'cities') {
      return json({ cities: await cache.get('cities', DAY, async () => toCities(await ask('BusSttnInfoInqireService/getCtyCodeList', {}))) })
    }
    if (wanted.action === 'stops') {
      const stops = await cache.get(`stops ${wanted.store}`, DAY, async () => {
        const place = await placeOf(wanted.store)
        return place && await stopsNear(place)
      })
      return stops ? json({ stops }) : json({ error: 'not_found' }, 404)
    }
    if (wanted.action === 'arrivals') {
      const { city, stop } = wanted
      return json({ arrivals: await cache.get(`arrivals ${city} ${stop}`, SOON, async () =>
        city === SEOUL ? toSeoulArrivals(await askSeoul('stationinfo/getStationByUid', { arsId: stop }))
          : toArrivals(await ask('ArvlInfoInqireService/getSttnAcctoArvlPrearngeInfoList', { cityCode: city, nodeId: stop }))) })
    }
    const { city, route } = wanted
    return json({ buses: await cache.get(`buses ${city} ${route}`, SOON, async () =>
      city === SEOUL ? toSeoulBuses(await askSeoul('buspos/getBusPosByRtid', { busRouteId: route }))
        : toBuses(await ask('BusLcInfoInqireService/getRouteAcctoBusLcList', { cityCode: city, routeId: route }))) })
  } catch (error) {
    console.error('[bus]', hide(error instanceof Error ? error.message : 'error'))
    return json({ error: 'failed' }, 502)
  }
})
