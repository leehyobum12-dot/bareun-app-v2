// 고른 음식으로 투표를 만들고 그 화면으로 간다
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { useToast } from '@/shared/ui/ToastProvider'
import { PicksApi } from '../api/picks.api'
import { menuBallots } from '../lib/ballot'
import { menuPath } from '../lib/menu'

export function useStartMenuVote() {
  const navigate = useNavigate()
  const toast = useToast()
  return useMutation({
    networkMode: 'always',
    mutationFn: async (dishes) => ({ id: await PicksApi.start(dishes.length), dishes }),
    onSuccess: ({ id, dishes }) => {
      menuBallots.voterOf(id, { dishes })
      navigate(menuPath(id, dishes), { state: { made: true } })
    },
    onError: (e) => toast.error(e.message),
  })
}
