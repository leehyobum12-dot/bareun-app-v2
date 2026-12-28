import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { FRIENDS_ENABLED } from '@/core/config/env'
import { useToast } from '@/shared/ui/ToastProvider'
import { FriendsApi } from '../api/friends.api'

/** 친구 화면의 자료. 마이페이지의 안 읽은 수도 같은 자료를 쓴다 */
export function useFriends(options) {
  const { user } = useAuth()
  const query = useQuery({ queryKey: ['friends', user?.id], queryFn: FriendsApi.board, enabled: FRIENDS_ENABLED && Boolean(user), staleTime: 0, ...options })
  const { friends = [], waiting = [] } = query.data ?? {}
  return { ...query, news: friends.reduce((sum, f) => sum + f.unread, 0) + waiting.length }
}

/** 친구 자료를 바꾸는 일. 실패하면 알려 주고, 성공하든 실패하든 새로 받는다 */
export function useFriendAction(run, onSuccess) {
  const toast = useToast()
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: run,
    onSuccess,
    onError: (e) => toast.error(e.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['friends'] }),
  })
}
