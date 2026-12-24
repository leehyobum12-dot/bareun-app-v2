// domains/chat/stores/chatStore.js
import { create } from 'zustand'
import { askChat, ChatConsentApi } from '../api/chat.api'

/*
 * [Zustand] AI 채팅 상태
 * - 상세를 보고 돌아와도 대화가 남도록 화면 밖에 둔다
 * - 건강 이야기가 담길 수 있어 기기에 저장하지 않는다 (새로고침·로그아웃하면 사라짐)
 * - agreed: AI 이용 동의. null이면 아직 확인 전. 동의하기 전에는 질문을 보내지 않고 waiting에 둔다
 * - regions: 홈에서 보고 있는 지역 (chatRegions). 이 지역에서 먼저 찾는다
 * - mapPicks: 지도에 이것만 표시할 추천 식당. null이면 전체 표시
 */
export const useChatStore = create((set, get) => ({
  messages: [],
  regions: [],
  pending: false,
  failed: false,
  mapPicks: null,
  agreed: null,
  waiting: '',
  consentError: '',

  /** 동의 여부를 확인하거나(check) 동의를 저장한다(agree). 끝나면 기다리던 질문을 보낸다 */
  consent: async (userId, action = 'check') => {
    if (get().agreed) return
    set({ consentError: '' })
    try {
      if (action === 'agree') await ChatConsentApi.agree(userId)
      const agreed = action === 'agree' || (await ChatConsentApi.has(userId))
      const { waiting } = get()
      set({ agreed, ...(agreed ? { waiting: '' } : {}) })
      if (agreed && waiting) await get().ask(waiting)
    } catch (error) {
      set({ consentError: error.message })
    }
  },

  withdraw: async (userId) => {
    await ChatConsentApi.withdraw(userId)
    get().restart()
    set({ agreed: false })
  },

  ask: async (question) => {
    const text = question.trim()
    if (!text || get().pending) return
    if (!get().agreed) {
      set({ waiting: text })
      return
    }
    set((s) => ({ messages: [...s.messages, { role: 'user', text }] }))
    await get().retry()
  },

  /** 마지막 질문을 (다시) 보낸다 */
  retry: async () => {
    const asked = get().messages
    set({ pending: true, failed: false })
    try {
      const answer = await askChat(asked, get().regions)
      // 기다리는 동안 로그아웃하거나 새 대화를 시작했으면 늦게 온 답을 버린다
      if (get().messages !== asked) return
      set({
        messages: [...asked, { role: 'assistant', ...answer }],
        pending: false,
        ...(answer.picks.length ? { mapPicks: answer.picks.map((p) => p.restaurant) } : {}),
      })
    } catch {
      if (get().messages === asked) set({ pending: false, failed: true })
    }
  },

  setRegions: (regions) => set({ regions }),
  clearMapPicks: () => set({ mapPicks: null }),
  restart: () => set({ messages: [], pending: false, failed: false, mapPicks: null }),
}))
