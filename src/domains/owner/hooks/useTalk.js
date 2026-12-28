// 사장님 이야기. 목록과 내 글은 한 번에 받고, 댓글은 글을 열 때 받는다
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/shared/ui/ToastProvider'
import { TalkApi } from '../api/talk.api'

const key = (storeId) => ['owner', 'talk', storeId]
export const useTalk = (storeId) => useQuery({ queryKey: [...key(storeId), 'board'], queryFn: () => TalkApi.get(storeId), staleTime: 30_000 })
export const useTalkPost = (storeId, id) => useQuery({ queryKey: [...key(storeId), id], queryFn: () => TalkApi.getPost(storeId, id), staleTime: 0, retry: false })

/** 저장하고, 새로 받고, 결과를 알린다. message가 함수면 저장한 답으로 고른다. 실패하면 false */
export function useTalkSave(storeId) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const save = async (work, message) => {
    setBusy(true)
    try {
      const answer = await work()
      await queryClient.invalidateQueries({ queryKey: key(storeId) })
      const text = typeof message === 'function' ? message(answer) : message
      if (text) toast.success(text)
      return true
    } catch (e) {
      toast.error(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, save }
}
