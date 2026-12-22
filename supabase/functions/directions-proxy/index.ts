// supabase/functions/directions-proxy/index.ts — 자동차 경로
//
// 회원의 현재 위치를 경로 서비스로 보낸다. OpenRouteService가 실패하면 OSRM 공개 서버를 쓴다.
// Secrets: ORS_API_KEY (무료 하루 2,000회)
import { json, serveMember } from '../_shared/member.ts'

const ORS_URL = 'https://api.openrouteservice.org/v2/directions/driving-car'
const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving'
const TIMEOUT = 8000

type Point = { lat: number; lng: number }
type Line = { coordinates?: [number, number][] }

const toPath = (line?: Line) => line?.coordinates?.map(([lng, lat]) => [lat, lng])
const inKorea = (lat: unknown, lng: unknown) =>
  typeof lat === 'number' && typeof lng === 'number' && lat >= 32 && lat <= 39 && lng >= 124 && lng <= 132

async function orsRoute(s: Point, g: Point) {
  const key = Deno.env.get('ORS_API_KEY')
  if (!key) return null
  try {
    const res = await fetch(`${ORS_URL}?start=${s.lng},${s.lat}&end=${g.lng},${g.lat}`, {
      headers: { Authorization: key }, signal: AbortSignal.timeout(TIMEOUT),
    })
    if (!res.ok) { console.warn('[directions] ORS', res.status); return null }
    const route = (await res.json())?.features?.[0]
    const path = toPath(route?.geometry)
    if (!path?.length) return null
    const { distance = 0, duration = 0 } = route.properties?.summary ?? {}
    return { path, summary: { distance, duration: duration * 1000, provider: 'ors' } } // 초 → 밀리초
  } catch { return null }
}

async function osrmRoute(s: Point, g: Point) {
  try {
    const res = await fetch(`${OSRM_BASE}/${s.lng},${s.lat};${g.lng},${g.lat}?overview=full&geometries=geojson&steps=false`,
      { signal: AbortSignal.timeout(TIMEOUT) })
    if (!res.ok) return null
    const route = (await res.json())?.routes?.[0]
    const path = toPath(route?.geometry)
    if (!path?.length) return null
    return { path, summary: { distance: route.distance, duration: route.duration * 1000, provider: 'osrm-dev' } }
  } catch { return null }
}

serveMember(
  { name: 'directions', userLimit: 50, totalLimit: 1500 },
  (body) => {
    const { startLat, startLng, goalLat, goalLng } = (body ?? {}) as Record<string, number>
    if (!inKorea(startLat, startLng) || !inKorea(goalLat, goalLng)) return null
    return { start: { lat: startLat, lng: startLng }, goal: { lat: goalLat, lng: goalLng } }
  },
  async ({ start, goal }) => {
    const route = (await orsRoute(start, goal)) ?? (await osrmRoute(start, goal))
    return route ? json(route) : json({ error: '경로를 찾을 수 없습니다.' }, 404)
  },
)
