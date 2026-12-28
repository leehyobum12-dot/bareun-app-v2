import { useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { StampsApi } from '../api/stamps.api'
import { KINDS } from '../lib/kinds'
import { newSeal, visitNews } from '../lib/stamps'
import { tr } from '@/core/i18n'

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
    keep: (storeId, kind, on) => start(
      () => StampsApi.keep(storeId, kind, on),
      () => toast.success(on ? tr(KINDS.find((k) => k.key === kind).saved) : kind === 'together' ? tr('같이 고르기에서 뺐어요.') : tr('저장을 풀었어요.')),
    ),
    /** 방금 남긴 기록과 새로 이룬 것을 onDone에 넘긴다. 기록은 남았는데 다시 읽지 못했으면 알림만 띄운다 */
    visit: (storeId, onDone) => {
      const before = query.data
      start(() => StampsApi.visit(storeId), (after) => {
        queryClient.invalidateQueries({ queryKey: ['diary'] })
        const made = after?.recent.find((v) => v.store.id === storeId && v.on === after.today)
        if (made) onDone({ ...made, news: visitNews(before, after), seal: newSeal(before, after) })
        else toast.success(tr('다녀온 기록을 남겼어요.'))
      })
    },
    removeVisit: (id) => start(() => StampsApi.removeVisit(user.id, id), () => {
      queryClient.invalidateQueries({ queryKey: ['diary'] })
      queryClient.invalidateQueries({ queryKey: ['photo-diary'] })
      toast.success(tr('기록을 지웠어요.'))
    }),
  }
}
