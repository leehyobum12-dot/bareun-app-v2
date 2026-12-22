// supabase/functions/geocode-proxy/index.ts — 가게 주소를 지도 좌표로 바꾼다
//
// 카카오가 실패하면 Nominatim(OpenStreetMap)을 쓴다.
// Secrets: KAKAO_REST_API_KEY
import { json, serveMember } from '../_shared/member.ts'

const KAKAO_LOCAL_URL = 'https://dapi.kakao.com/v2/local/search/address.json'
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const TIMEOUT = 8000

const point = (lat: string, lng: string, provider: string) => {
  const p = { lat: parseFloat(lat), lng: parseFloat(lng), provider }
  return Number.isFinite(p.lat) && Number.isFinite(p.lng) ? p : null
}

async function kakaoGeocode(query: string) {
  const key = Deno.env.get('KAKAO_REST_API_KEY')
  if (!key) return null
  try {
    const res = await fetch(`${KAKAO_LOCAL_URL}?query=${encodeURIComponent(query)}&analyze_type=exact`, {
      headers: { Authorization: `KakaoAK ${key}` }, signal: AbortSignal.timeout(TIMEOUT),
    })
    if (!res.ok) { console.warn('[geocode] Kakao', res.status); return null }
    const doc = (await res.json())?.documents?.[0]
    return point(doc?.road_address?.y ?? doc?.address?.y, doc?.road_address?.x ?? doc?.address?.x, 'kakao')
  } catch { return null }
}

async function nominatimGeocode(query: string) {
  try {
    const res = await fetch(`${NOMINATIM_URL}?format=jsonv2&limit=1&countrycodes=kr&q=${encodeURIComponent(query)}`, {
      headers: { 'User-Agent': 'bareun-restaurant-app/1.0' }, signal: AbortSignal.timeout(TIMEOUT),
    })
    if (!res.ok) return null
    const place = (await res.json())?.[0]
    return point(place?.lat, place?.lon, 'osm-fallback')
  } catch { return null }
}

serveMember(
  { name: 'geocode', userLimit: 30, totalLimit: 1000 },
  (body) => {
    const query = (body as { query?: unknown } | null)?.query
    return typeof query === 'string' && query.trim() && query.length <= 200 ? query.trim() : null
  },
  async (query) => {
    const place = (await kakaoGeocode(query)) ?? (await nominatimGeocode(query))
    return place ? json(place) : json({ error: '주소를 찾을 수 없습니다.' }, 404)
  },
)
