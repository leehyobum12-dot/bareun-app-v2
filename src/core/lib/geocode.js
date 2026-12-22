// src/core/lib/geocode.js
import { supabase } from '@/core/lib/supabase'

const PRECISIONS = ['address', 'road', 'area']

/**
 * 주소 → 지도의 시작 위치 (Edge Function 경유). 찾지 못하면 null
 *
 * 저장할 좌표가 아니라 사장님이 핀을 맞추기 시작할 곳이다.
 * precision이 없는 응답은 저장할 수 없는 카카오 좌표를 주던 예전 함수가 보낸 것이므로 쓰지 않는다.
 */
export async function findStartPoint(address, area) {
  const { data, error } = await supabase.functions.invoke('geocode-proxy', {
    body: { query: address, area },
  })
  if (error || !PRECISIONS.includes(data?.precision)) return null
  return { lat: data.lat, lng: data.lng, precision: data.precision }
}
