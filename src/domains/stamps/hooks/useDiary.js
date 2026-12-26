import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { tr } from '@/core/i18n'
import { StampsApi } from '../api/stamps.api'

/** 한 달 일기. month가 없으면 이번 달. 달을 넘기는 동안에는 보던 달을 그대로 둔다 */
export function useDiary(month) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['diary', user?.id, month ?? 'now'],
    queryFn: () => StampsApi.diary(month),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  })
}

/** 느낌과 한 줄 적기 */
export function useWriteDiary(onDone) {
  const toast = useToast()
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: StampsApi.writeDiary,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['diary'] })
      toast.success(tr('일기에 남겼어요.'))
      onDone()
    },
    onError: (e) => toast.error(e.message),
  })
}
