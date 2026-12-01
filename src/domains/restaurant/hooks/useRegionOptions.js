// src/domains/restaurant/hooks/useRegionOptions.js
import { useQuery } from '@tanstack/react-query'
import { RestaurantApi } from '../api/restaurant.api'
import { buildRegionTree } from '../lib/regionTree'

const EMPTY_TREE = buildRegionTree([])

/**
 * 지역 드롭다운 트리 (DB 실데이터 기준, 1시간 캐시).
 * 실패 시 빈 트리 → 시군구·읍면동 select 가 숨겨질 뿐 화면은 동작.
 */
export function useRegionOptions() {
  const { data } = useQuery({
    queryKey: ['region-options'],
    queryFn: async () => buildRegionTree(await RestaurantApi.listRegionOptions()),
    staleTime: 60 * 60 * 1000,
  })
  return data ?? EMPTY_TREE
}
