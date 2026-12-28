// 직원, 재고, 가계부. 한 번에 받아 여러 화면이 함께 쓴다
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/shared/ui/ToastProvider'
import { TeamApi } from '../api/team.api'

const EMPTY = { staff: [], shifts: [], pays: [], stock: [], ledger: [] }

export function useTeam(storeId, enabled) {
  const query = useQuery({ queryKey: ['owner', 'team', storeId], queryFn: () => TeamApi.get(storeId), enabled })
  return { ...EMPTY, ...query.data, isLoading: query.isLoading, isError: query.isError && !query.data, refetch: query.refetch }
}

const NO_DAYS = { marks: [], events: [] }

/** 직원 근태 표시와 사장님 일정. 키가 ['owner','team']로 시작해 useTeamSave가 함께 새로 받는다 */
export function useCalendar(storeId, enabled) {
  const query = useQuery({ queryKey: ['owner', 'team', storeId, 'calendar'], queryFn: () => TeamApi.getCalendar(storeId), enabled })
  return { ...NO_DAYS, ...query.data, isLoading: query.isLoading, isError: query.isError && !query.data, refetch: query.refetch }
}

/** 저장하고, 새로 받고, 결과를 알린다. 실패하면 false */
export function useTeamSave(storeId) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const save = async (work, message) => {
    setBusy(true)
    try {
      await work()
      await queryClient.invalidateQueries({ queryKey: ['owner', 'team', storeId] })
      toast.success(message)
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
