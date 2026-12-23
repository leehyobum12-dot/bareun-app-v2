import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { LocalApi } from '../api/local.api'

export const useLocalList = () => useQuery({ queryKey: ['local', 'list'], queryFn: LocalApi.list })

/** 내 추천과 '기대와 달랐어요'. 로그인하지 않았으면 부르지 않는다 */
export function useMyLocal() {
  const { user } = useAuth()
  return { ...useQuery({ queryKey: ['local', 'mine', user?.id], queryFn: LocalApi.mine, enabled: Boolean(user), staleTime: 0 }), signedIn: Boolean(user) }
}

/** 추천 보내기, 거두기, 의견 보내기. 끝나면 목록과 내 추천을 다시 읽는다 */
export function useLocalChange(run, onSuccess) {
  const toast = useToast()
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: run,
    onSuccess: async (_, input) => {
      await queryClient.invalidateQueries({ queryKey: ['local'] })
      onSuccess(input)
    },
    onError: (e) => toast.error(e.message),
  })
}
