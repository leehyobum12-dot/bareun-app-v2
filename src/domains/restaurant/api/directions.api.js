// src/domains/restaurant/api/directions.api.js
// [v3.2] Edge Function 경유 (키 서버 관리, 공급사 교체 무관)
import { supabase } from '@/core/lib/supabase'

export async function getDirections(start, goal) {
  const { data, error } = await supabase.functions.invoke('directions-proxy', {
    body: {
      startLat: start.lat, startLng: start.lng,
      goalLat: goal.lat, goalLng: goal.lng,
    },
  })
  if (error) throw new Error('경로 조회에 실패했습니다.')
  if (!data?.path?.length) throw new Error('경로를 찾을 수 없습니다.')
  return { path: data.path, summary: data.summary }
}