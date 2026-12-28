import { useQuery } from '@tanstack/react-query'
import { FeedApi } from '@/domains/feed/api/feed.api'

/**
 * 목록 카드에 쓸 사장님 사진 { [식당 번호]: 한 시간 동안 열리는 주소 } (supabase/sql/store_covers.sql)
 * - 사장님 소식이 닫혀 있거나 사진이 없으면 비어 있고, 카드는 음식 그림을 그대로 쓴다
 * - 주소가 한 시간 뒤 닫히므로 30분마다 새로 받는다
 */
export const useCovers = () => useQuery({
  queryKey: ['store-covers'],
  queryFn: async () => {
    const paths = (await FeedApi.covers()) ?? {}
    const list = [...new Set(Object.values(paths))]
    if (!list.length) return {}
    const urls = await FeedApi.photoUrls(list)
    return Object.fromEntries(Object.entries(paths).filter(([, path]) => urls[path]).map(([id, path]) => [id, urls[path]]))
  },
  staleTime: 30 * 60_000,
  refetchInterval: 30 * 60_000,
  retry: 1,
})
