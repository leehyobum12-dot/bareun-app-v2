// supabase/functions/geocode-proxy/index.ts
// [v5] 체인: Kakao → Nominatim (Naver는 벤더 210으로 제외, 복구 시 선두 재결합)

const KAKAO_LOCAL_URL = 'https://dapi.kakao.com/v2/local/search/address.json'
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

async function kakaoGeocode(query: string) {
  const key = Deno.env.get('KAKAO_REST_API_KEY')
  if (!key) { console.warn('[geocode-proxy] Kakao 키 미설정'); return null }
  try {
    const res = await fetch(
      `${KAKAO_LOCAL_URL}?query=${encodeURIComponent(query)}&analyze_type=exact`,
      { headers: { Authorization: `KakaoAK ${key}` } },
    )
    if (!res.ok) { console.warn('[geocode-proxy] Kakao 오류:', res.status); return null }
    const data = await res.json()
    const doc = data?.documents?.[0]
    if (!doc) return null
    const x = doc.road_address?.x ?? doc.address?.x   // 경도
    const y = doc.road_address?.y ?? doc.address?.y   // 위도
    if (!x || !y) return null
    return { lat: parseFloat(y), lng: parseFloat(x), provider: 'kakao' }
  } catch (e) {
    console.warn('[geocode-proxy] Kakao 예외:', e)
    return null
  }
}

async function nominatimGeocode(query: string) {
  try {
    const res = await fetch(
      `${NOMINATIM_URL}?format=jsonv2&limit=1&countrycodes=kr&q=${encodeURIComponent(query)}`,
      { headers: { 'User-Agent': 'bareun-restaurant-app/1.0' } },
    )
    if (!res.ok) return null
    const data = await res.json()
    if (!data?.length) return null
    return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), provider: 'osm-fallback' }
  } catch { return null }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { query } = await req.json()
    if (!query?.trim()) {
      return new Response(JSON.stringify({ error: '주소가 필요합니다.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }
    const result = (await kakaoGeocode(query)) ?? (await nominatimGeocode(query))
    if (!result) {
      return new Response(JSON.stringify({ error: '주소를 찾을 수 없습니다.', query }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }
    return new Response(JSON.stringify(result),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})