// src/domains/restaurant/hooks/useLocationPermission.js
import { useState } from 'react'
import { getCurrentPosition } from '@/core/utils/geo'
import { useToast } from '@/app/providers/ToastProvider'

/**
 * [v3.4.1] 위치 기반 탐색 "토글" 훅
 *
 * UX 원칙:
 *   - ON  → 내 주변 식당 (반경 검색)
 *   - OFF → 지역 탐색 모드 (시/군/구 필터)
 *   - 좌표는 꺼도 유지 → 재켜기 시 권한 재요청 없이 즉시 전환
 */
export function useLocationPermission() {
  const [userLoc, setUserLoc] = useState(null)
  const [nearbyMode, setNearbyMode] = useState(false)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const enable = async () => {
    if (busy) return
    // 이미 좌표가 있으면 즉시 전환 (권한 재요청 없음)
    if (userLoc) {
      setNearbyMode(true)
      toast.success('내 주변 식당을 보여드려요.')
      return
    }
    setBusy(true)
    try {
      const loc = await getCurrentPosition()
      setUserLoc(loc)
      setNearbyMode(true)
      toast.success('내 주변 식당을 보여드려요.')
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  const disable = () => {
    setNearbyMode(false)
    toast.info('지역 탐색 모드로 전환했어요.')
  }

  const toggleNearby = () => (nearbyMode ? disable() : enable())

  return { userLoc, nearbyMode, busy, toggleNearby }
}