// 사장님 소식과 팔로우. 앱의 값(VITE_OWNER_FEED)과 관리자의 스위치가 모두 켜져 있을 때만 서버를 부른다
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { OWNER_FEED_ENABLED } from '@/core/config/env'
import { useAuth } from '@/domains/auth'
import { appStateQuery } from '@/shared/hooks/useAppState'
import { useToast } from '@/shared/ui/ToastProvider'
import { FeedApi } from '../api/feed.api'
import { tr } from '@/core/i18n'

/** 스위치를 확인할 때까지는 닫힌 것으로 본다. 꺼 둔 화면이 잠깐 보였다 사라지지 않게 한다 */
export function useFeedState() {
  const { data, isLoading } = useQuery({ ...appStateQuery(), enabled: OWNER_FEED_ENABLED })
  return { on: OWNER_FEED_ENABLED && Boolean(data) && data.off.feed === undefined, waiting: isLoading }
}
export const useFeedOn = () => useFeedState().on

/** 가게 상세: { owner, mine, following, posts } */
export function useStoreFeed(storeId) {
  const { user } = useAuth()
  return useQuery({ queryKey: ['feed', 'store', storeId, user?.id], queryFn: () => FeedApi.store(storeId), staleTime: 60_000 }).data
}

/** 내가 팔로우한 사장님과 새 소식: { fresh, stores, posts } */
export function useFollows() {
  const { user } = useAuth()
  const on = useFeedOn()
  return useQuery({ queryKey: ['feed', 'mine', user?.id], queryFn: FeedApi.mine, enabled: on && Boolean(user), staleTime: 60_000 })
}

export function useFollow() {
  const toast = useToast()
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ storeId, on }) => {
      await FeedApi.follow(storeId, on)
      await queryClient.invalidateQueries({ queryKey: ['feed'] })
    },
    onSuccess: (_, { on }) => toast.success(on ? tr('팔로우했어요. 새 소식은 마이페이지에서 모아 볼 수 있어요.') : tr('팔로우를 끊었어요.')),
    onError: (e) => toast.error(e.message),
  })
}

/** 사진 주소. 한 시간 뒤에 닫히므로 그 전에 새로 받는다 */
export function useNewsPhotos(paths) {
  const { data = {} } = useQuery({
    queryKey: ['news-photos', ...paths], queryFn: () => FeedApi.photoUrls(paths),
    enabled: paths.length > 0, staleTime: 50 * 60_000, refetchInterval: 50 * 60_000,
  })
  return data
}
