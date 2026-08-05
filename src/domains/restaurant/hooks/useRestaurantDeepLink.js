// src/domains/restaurant/hooks/useRestaurantDeepLink.js
import { useState, useEffect } from 'react'
import { RestaurantApi } from '../api/restaurant.api'
import { useToast } from '@/app/providers/ToastProvider'

/**
 * [v3.3] 딥링크 동기화 훅
 * 
 * 책임:
 *   - /r/:storeId URL 파라미터 감지
 *   - 식당 목록에 있으면 재사용, 없으면 단건 조회
 *   - 상세 모달 상태 관리
 */
export function useRestaurantDeepLink(storeId, restaurants) {
  const [detailTarget, setDetailTarget] = useState(null)
  const toast = useToast()

  useEffect(() => {
    if (!storeId) {
      setDetailTarget(null)
      return
    }

    const found = restaurants.find(r => String(r.id) === String(storeId))
    if (found) {
      setDetailTarget(found)
      return
    }

    RestaurantApi.getById(storeId)
      .then(r => r ? setDetailTarget(r) : toast.error('식당을 찾을 수 없습니다.'))
      .catch(() => toast.error('식당을 불러오지 못했습니다.'))
  }, [storeId, restaurants, toast])

  return { detailTarget, setDetailTarget }
}