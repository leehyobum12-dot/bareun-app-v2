// 고른 식당으로 투표를 만들고 그 화면으로 간다
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { useToast } from '@/shared/ui/ToastProvider'
import { PicksApi } from '../api/picks.api'
import { ballotPath, regionCodes, storeBallots } from '../lib/ballot'

/** mutate(식당들). 식당에는 province와 sigungu가 있어야 받은 사람이 찾을 수 있다. 함수를 주면 먼저 불러온다 */
export function useStartPick() {
  const navigate = useNavigate()
  const toast = useToast()
  return useMutation({
    networkMode: 'always',
    mutationFn: async (from) => {
      const stores = typeof from === 'function' ? await from() : from
      return { id: await PicksApi.start(stores.length), stores }
    },
    onSuccess: ({ id, stores }) => {
      const ids = stores.map((s) => s.id)
      const codes = regionCodes(stores)
      storeBallots.voterOf(id, { stores: ids, codes }) // 만든 투표를 이 기기에서 다시 찾을 수 있게 적어 둔다
      navigate(ballotPath(id, ids, codes), { state: { made: true } })
    },
    onError: (e) => toast.error(e.message),
  })
}
