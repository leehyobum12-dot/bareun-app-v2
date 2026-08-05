// supabase/functions/directions-proxy/index.ts
// [v2] 체인: OpenRouteService → OSRM 공개(베타 저트래픽 한정)

const ORS_URL = 'https://api.openrouteservice.org/v2/directions/driving-car'
const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

async function orsRoute(s: { lat: number; lng: number }, g: { lat: number; lng: number }) {
  const key = Deno.env.get('ORS_API_KEY')
  if (!key) { console.warn('[directions-proxy] ORS 키 미설정'); return null }
  try {
    const res = await fetch(`${ORS_URL}?start=${s.lng},${s.lat}&end=${g.lng},${g.lat}`, {
      headers: { Authorization: key },
    })
    if (!res.ok) { console.warn('[directions-proxy] ORS 오류:', res.status); return null }
    const data = await res.json()
    const f = data?.features?.[0]
    if (!f?.geometry?.coordinates?.length) return null
    return {
      path: f.geometry.coordinates.map(([lng, lat]: number[]) => [lat, lng]),
      summary: {
        distance: f.properties?.summary?.distance ?? 0,
        duration: (f.properties?.summary?.duration ?? 0) * 1000, // 초 → ms
        provider: 'ors',
      },
    }
  } catch (e) {
    console.warn('[directions-proxy] ORS 예외:', e)
    return null
  }
}

async function osrmRoute(s: { lat: number; lng: number }, g: { lat: number; lng: number }) {
  try {
    const res = await fetch(
      `${OSRM_BASE}/${s.lng},${s.lat};${g.lng},${g.lat}?overview=full&geometries=geojson&steps=false`,
    )
    if (!res.ok) return null
    const data = await res.json()
    const route = data?.routes?.[0]
    if (!route?.geometry?.coordinates?.length) return null
    return {
      path: route.geometry.coordinates.map(([lng, lat]: number[]) => [lat, lng]),
      summary: { distance: route.distance, duration: route.duration * 1000, provider: 'osrm-dev' },
    }
  } catch { return null }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'POST 요청만 허용됩니다.' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
  try {
    const { startLat, startLng, goalLat, goalLng } = await req.json()
    if ([startLat, startLng, goalLat, goalLng].some((v) => typeof v !== 'number')) {
      return new Response(JSON.stringify({ error: '유효하지 않은 좌표입니다.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }
    const s = { lat: startLat, lng: startLng }
    const g = { lat: goalLat, lng: goalLng }

    const result = (await orsRoute(s, g)) ?? (await osrmRoute(s, g))
    if (!result) {
      return new Response(JSON.stringify({ error: '경로를 찾을 수 없습니다.' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }
    return new Response(JSON.stringify(result),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})