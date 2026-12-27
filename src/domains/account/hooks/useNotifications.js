// 받은 알림. 마이페이지의 안 읽은 수와 알림 화면이 같은 자료를 쓴다
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { tr } from '@/core/i18n'
import { AccountApi } from '../api/account.api'

export function useNotifications() {
  const { user } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const key = ['notifications', user?.id]
  const query = useQuery({
    queryKey: key,
    queryFn: AccountApi.notifications,
    enabled: Boolean(user),
    staleTime: 0, // 방금 온 답변 알림이 바로 보이게 한다
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })
  const readAll = useMutation({
    networkMode: 'always',
    mutationFn: () => AccountApi.readAllNotifications(user.id),
    onError: () => toast.error(tr('읽음으로 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.')),
    onSettled: refresh,
  })

  return {
    ...query,
    list: query.data ?? [],
    unread: (query.data ?? []).filter((n) => !n.is_read).length,
    // 읽음으로 바꾸지 못해도 알림이 가리키는 화면은 열려야 하므로 실패는 넘어간다
    read: (id) => AccountApi.readNotification(id).catch(() => {}).finally(refresh),
    readAll: () => readAll.mutate(),
    readingAll: readAll.isPending,
  }
}
