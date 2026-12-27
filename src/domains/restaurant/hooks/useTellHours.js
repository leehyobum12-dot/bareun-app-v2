import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/shared/ui/ToastProvider'
import { tr } from '@/core/i18n'
import { RestaurantApi } from '../api/restaurant.api'

/** 영업시간과 쉬는 날 알려 주기. answer: { hours?, closed? } */
export function useTellHours(storeId, onDone) {
  const toast = useToast()
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: (answer) => RestaurantApi.tellHours(storeId, answer),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['store-board', storeId] })
      toast.success(tr('저장했어요. 알려 주셔서 고맙습니다.'))
      onDone?.()
    },
    onError: (e) => toast.error(e.message),
  })
}
