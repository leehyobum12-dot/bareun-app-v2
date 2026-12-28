// 라운지의 오늘 영업, 소식, 챙길 날짜, 메뉴 노트. 한 번에 받아 여러 화면이 함께 쓴다
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/shared/ui/ToastProvider'
import { DeskApi } from '../api/desk.api'

const EMPTY = { today: null, news: [], dates: [], menus: [] }

export function useDesk(storeId, enabled) {
  const query = useQuery({ queryKey: ['owner', 'desk', storeId], queryFn: () => DeskApi.get(storeId), enabled })
  return { ...(query.data ?? EMPTY), isLoading: query.isLoading, isError: query.isError && !query.data, refetch: query.refetch }
}

/** 저장하고, 화면을 새로 받고, 결과를 알린다. 실패하면 false */
export function useDeskSave(storeId) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const save = async (work, message) => {
    setBusy(true)
    try {
      const result = await work()
      // 손님 화면의 안내(['store-board'])도 바로 바뀌어야 한다
      await Promise.all([['owner', 'desk', storeId], ['store-board'], ['feed']].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      toast.success(typeof message === 'function' ? message(result) : message)
      return true
    } catch (e) {
      toast.error(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, save }
}
