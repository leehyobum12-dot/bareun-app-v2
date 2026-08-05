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
export function useRestaurantFeed(user, userLoc) {
  const { search, district, sigungu, emd, bizType } = useFilterStore()
  const debounced = useDebounce(search, 500)

  const filters = useMemo(() => ({
    district: district !== '전체 지역' ? district : null,
    sigungu: sigungu,
    emd: district !== '전체 지역' && emd !== '전체 동네' ? emd : null,
    bizType: bizType !== '전체' ? bizType : null,
    avoidTags: buildAvoidTags(user?.healthProfile),
    keyword: debounced.trim() || null,
  }), [district, sigungu, emd, bizType, debounced, user?.healthProfile])

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    error,
  } = useInfiniteQuery({
    queryKey: ['restaurants', filters, userLoc],
    queryFn: ({ pageParam = 0 }) =>
      userLoc
        ? RestaurantApi.listNearby({ lat: userLoc[0], lng: userLoc[1], filters, page: pageParam })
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