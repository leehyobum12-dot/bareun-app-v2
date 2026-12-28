// supabase/functions/geocode-proxy/index.ts — 가게 주소로 지도의 시작 위치를 찾는다
//
// 저장할 좌표는 사장님이 지도에서 핀을 맞춰 정한다.
// 카카오·네이버·구글의 좌표는 약관상 DB에 저장할 수 없으므로 OpenStreetMap(Nominatim)만 쓴다.
// 이용 정책(1초에 한 번, 앱을 밝히는 User-Agent): https://operations.osmfoundation.org/policies/nominatim/
import { json, serveMember } from '../_shared/member.ts'

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const USER_AGENT = 'bareun-restaurant-app/1.0 (+https://bareun-restaurant.shop)'
const TIMEOUT = 5000
const INTERVAL = 1100

const text = (value: unknown) =>
  typeof value === 'string' && value.trim() && value.length <= 200 ? value.trim() : null

async function search(query: string) {
  try {
    const res = await fetch(`${NOMINATIM_URL}?format=jsonv2&limit=1&countrycodes=kr&q=${encodeURIComponent(query)}`, {
      headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT),
    })
    if (!res.ok) { console.warn('[geocode] Nominatim', res.status); return null }
    const place = (await res.json())?.[0]
    const lat = parseFloat(place?.lat)
    const lng = parseFloat(place?.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    // place_rank: 30 건물·장소, 26~27 도로, 그보다 작으면 동네 (https://nominatim.org/release-docs/latest/customize/Ranking/)
    const rank = Number(place.place_rank)
    return { lat, lng, precision: rank >= 28 ? 'address' : rank >= 26 ? 'road' : 'area' }
  } catch { return null }
}

serveMember(
  { name: 'geocode', userLimit: 30, totalLimit: 1000 },
  (body) => {
    const input = body as { query?: unknown; area?: unknown } | null
    const query = text(input?.query)
    return query ? { query, area: text(input?.area) } : null
  },
  async ({ query, area }) => {
    let place = await search(query)
    if (!place && area) {
      await new Promise((resolve) => setTimeout(resolve, INTERVAL))
      place = await search(area)
      if (place) place.precision = 'area'
    }
    return place ? json(place) : json({ error: '주소를 찾을 수 없습니다.' }, 404)
  },
)
