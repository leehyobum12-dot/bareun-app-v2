// 대화방의 메시지. 보고 있는 동안 새것을 받고, 보낸 것은 먼저 화면에 보여 준다
import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { newId } from '@/shared/utils/id'
import { FriendsApi } from '../api/friends.api'
import { mergeMessages, PAGE } from '../lib/friends'

const REFRESH_MS = 5000 // 화면이 가려져 있으면 받지 않는다

export function useChat(friend) {
  const { user } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const key = ['friend-chat', user?.id, friend]
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const fresh = await FriendsApi.chat(friend)
      const old = queryClient.getQueryData(key)
      return { ...fresh, more: old ? old.more : fresh.messages.length === PAGE, messages: mergeMessages(old?.messages, fresh.messages) }
    },
    staleTime: 0,
    gcTime: 0, // 화면을 나가면 대화를 기기에 남기지 않는다
    refetchInterval: (q) => (q.state.data?.ended || (q.state.error && !q.state.data) ? false : REFRESH_MS),
  })

  const [loadingOlder, setLoadingOlder] = useState(false)
  const loadOlder = async () => {
    setLoadingOlder(true)
    try {
      const { messages } = await FriendsApi.chat(friend, query.data.messages[0].at)
      queryClient.setQueryData(key, (now) => ({ ...now, more: messages.length === PAGE, messages: mergeMessages(now.messages, messages) }))
    } catch (e) {
      toast.error(e.message)
    }
    setLoadingOlder(false)
  }

  // 보내는 중이거나 보내지 못한 것. 누른 순서대로 하나씩 보낸다
  const [outbox, setOutbox] = useState([])
  const line = useRef(Promise.resolve())
  const push = (item) => {
    line.current = line.current.then(async () => {
      try {
        await FriendsApi.send({ id: item.id, friend, text: item.text, store: item.store })
        await query.refetch()
        setOutbox((list) => list.filter((m) => m.id !== item.id))
      } catch (e) {
        setOutbox((list) => list.map((m) => (m.id === item.id ? { ...m, failed: e.message } : m)))
      }
    })
  }
  const send = (content) => {
    const item = { id: newId(), mine: true, at: new Date().toISOString(), ...content }
    setOutbox((list) => [...list, item])
    push(item)
  }
  const resend = (item) => {
    setOutbox((list) => list.map((m) => (m.id === item.id ? { ...m, failed: null } : m)))
    push(item)
  }

  const like = async (id, on) => {
    const mark = (liked) => queryClient.setQueryData(key, (now) => ({ ...now, messages: now.messages.map((m) => (m.id === id ? { ...m, liked } : m)) }))
    await queryClient.cancelQueries({ queryKey: key }) // 누르기 전에 떠난 요청이 늦게 와서 되돌리지 않게 한다
    mark(on)
    try {
      await FriendsApi.like(id, on)
    } catch (e) {
      mark(!on)
      toast.error(e.message)
    }
  }

  const sent = new Set(query.data?.messages.map((m) => m.id))
  return {
    ...query, loadOlder, loadingOlder, send, resend, like,
    outbox: outbox.filter((m) => !sent.has(m.id)),
    drop: (id) => setOutbox((list) => list.filter((m) => m.id !== id)),
  }
}
