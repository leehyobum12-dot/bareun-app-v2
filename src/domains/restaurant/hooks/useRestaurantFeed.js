// src/domains/restaurant/hooks/useRestaurantFeed.js
import { useInfiniteQuery } from '@tanstack/react-query'
import { RestaurantApi } from '../api/restaurant.api'
import { PAGE_SIZE } from '../constants'
import { useMemo } from 'react'
import { buildAvoidTags } from '../lib/avoidTags'
import { useDebounce } from '@/shared/hooks/useDebounce'
import { useFilterStore } from '../stores/filterStore'

/**
 * [v3.3] 식당 목록 무한 스크롤 훅
 * 
 * 책임:
 *   - 필터 상태 구독 (filterStore)
 *   - TanStack Query로 무한 스크롤 관리
 *   - restaurants 배열 반환
 */
export function useRestaurantFeed(user, userLoc, radius = 3000) {
  const { search, district, sigungu, emd, bizType } = useFilterStore()
  const debounced = useDebounce(search, 500)

 const filters = useMemo(() => ({
  district: userLoc ? null : (district !== '전체 지역' ? district : null),
  sigungu:  userLoc ? null : sigungu,
  // ✅ 읍면동은 시군구 선택 후에만 의미 있음 (동명 충돌 방지)
  emd:      userLoc ? null : (sigungu && emd !== '전체 동네' ? emd : null),
  bizType: bizType !== '전체' ? bizType : null,
  avoidTags: buildAvoidTags(user?.healthProfile),
  keyword: debounced.trim() || null,
}), [userLoc, district, sigungu, emd, bizType, debounced, user?.healthProfile])

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    error,
  } = useInfiniteQuery({
    // radius는 내 주변 모드에서만 결과에 영향 → 지역 모드에서는 키에서 제외(불필요한 refetch 방지)
    queryKey: ['restaurants', filters, userLoc, userLoc ? radius : null],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      userLoc
        ? RestaurantApi.listNearby({
          lat: userLoc[0], lng: userLoc[1],
          filters, page: pageParam,
          radiusMeters: radius,
        })
        : RestaurantApi.listByFilter({ filters, page: pageParam }),
    getNextPageParam: (lastPage, allPages) => {
      if (userLoc) return undefined
      return lastPage.length === PAGE_SIZE ? allPages.length : undefined
    },
  })

  const restaurants = data?.pages.flat() ?? []

  return {
    restaurants,
    filters,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    error,
  }
}