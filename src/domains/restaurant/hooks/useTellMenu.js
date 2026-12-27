import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/shared/ui/ToastProvider'
import { tr } from '@/core/i18n'
import { RestaurantApi } from '../api/restaurant.api'

/** 메뉴와 가격 알려 주기 */
export function useTellMenu(storeId, onDone) {
  const toast = useToast()
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: (tips) => RestaurantApi.tellMenu(storeId, tips),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['store-board', storeId] })
      toast.success(tr('저장했어요. 알려 주셔서 고맙습니다.'))
      onDone()
    },
    onError: (e) => toast.error(e.message),
  })
}
