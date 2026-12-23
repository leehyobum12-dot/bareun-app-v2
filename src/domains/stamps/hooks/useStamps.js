import { useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { StampsApi } from '../api/stamps.api'
import { newStamps } from '../lib/stamps'

/** 내 저장과 다녀온 기록. 로그인하지 않았으면 부르지 않는다 */
export function useStamps() {
  const { user } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const key = ['stamps', user?.id]
  const query = useQuery({ queryKey: key, queryFn: StampsApi.mine, enabled: Boolean(user) })
  const refresh = () => queryClient.fetchQuery({ queryKey: key, queryFn: StampsApi.mine, staleTime: 0 })

  // 바꾸기는 됐는데 다시 읽기만 실패하면 다음에 새로 읽는다
  const change = useMutation({
    networkMode: 'always',
    mutationFn: async ({ run }) => {
      await run()
      return refresh().catch(() => { queryClient.invalidateQueries({ queryKey: key }) })
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => { running.current = false },
  })
  // busy는 화면을 다시 그린 뒤에야 버튼을 막으므로, 빠르게 두 번 누른 것은 여기서 거른다
  const running = useRef(false)
  const start = (run, onSuccess) => {
    if (running.current) return
    running.current = true
    change.mutate({ run }, { onSuccess })
  }

  return {
    ...query,
    signedIn: Boolean(user),
    busy: change.isPending,
    save: (storeId, saved) => start(
      () => StampsApi.save(storeId, saved),
      () => toast.success(saved ? '저장했어요. 인증이나 영업시간이 바뀌면 알려 드릴게요.' : '저장을 풀었어요.'),
    ),
    visit: (storeId) => {
      const before = query.data
      start(() => StampsApi.visit(storeId), (after) => {
        const names = after ? newStamps(before, after) : []
        toast.success(names.length ? `${names.join(', ')} 도장을 찍었어요!` : '다녀온 기록을 남겼어요.')
      })
    },
    removeVisit: (id) => start(() => StampsApi.removeVisit(id), () => toast.success('기록을 지웠어요.')),
  }
}
