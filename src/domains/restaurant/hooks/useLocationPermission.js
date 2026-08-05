// src/domains/restaurant/hooks/useLocationPermission.js
import { useState } from 'react'
import { getCurrentPosition } from '@/core/utils/geo'
import { useToast } from '@/app/providers/ToastProvider'

/**
 * [v3.3] 위치 권한 훅
 * 
 * 책임:
 *   - 현재 위치 상태 관리
 *   - 위치 권한 요청 + 에러 처리
 */
export function useLocationPermission() {
  const [userLoc, setUserLoc] = useState(null)
  const toast = useToast()

  const locate = async () => {
    try {
      const loc = await getCurrentPosition()
      setUserLoc(loc)
      toast.success('현재 위치를 불러왔습니다.')
    } catch (e) {
      toast.error(e.message)
    }
  }

  return { userLoc, locate }
}