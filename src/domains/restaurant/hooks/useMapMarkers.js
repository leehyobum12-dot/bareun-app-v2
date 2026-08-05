// src/domains/restaurant/hooks/useMapMarkers.js
import { useQuery } from '@tanstack/react-query'
import { RestaurantApi } from '../api/restaurant.api'

/**
 * [v3.3] 지도 마커 훅
 * 
 * 책임:
 *   - filters만 의존 (userLoc 무관)
 *   - 식당 목록과 독립적으로 캐싱
 */
export function useMapMarkers(filters) {
  const { data: markers = [] } = useQuery({
    queryKey: ['markers', filters],
    queryFn: () => RestaurantApi.listMarkers({ filters }),
  })

  return markers
}