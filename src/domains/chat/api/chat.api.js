// domains/chat/api/chat.api.js — AI 채팅 (Edge Function 경유)
import { supabase } from '@/core/lib/supabase'
import { from, run } from '@/core/lib/api'
import { RestaurantApi } from '@/domains/restaurant/api/restaurant.api'
import { lang, tr } from '@/core/i18n'

const MAX_PICKS = 3
const HISTORY = 6 // 앞의 대화는 이만큼만 보낸다 (비용과 개인정보를 줄이기 위해)

// AI가 형식을 어겨도 화면이 깨지지 않게, 약속한 모양만 남긴다
const list = (v) => (Array.isArray(v) ? v : [])
const isText = (v) => typeof v === 'string' && v.trim() !== ''

/** 최근 대화만 추린다. AI 서버는 첫 말이 사용자 것이어야 하므로 앞에 걸린 답변은 뺀다 */
function recent(messages) {
  const tail = messages.slice(-HISTORY)
  return tail[0]?.role === 'assistant' ? tail.slice(1) : tail
}

/** '첫 번째 집은 어때?'를 알아듣도록, 앞에서 추천한 식당을 답변 뒤에 붙여 보낸다 */
const withPicks = (text, picks) =>
  picks?.length ? `${text}\n(추천한 식당: ${picks.map((p) => p.restaurant.store_name).join(', ')})` : text

/** AI 이용 동의. 동의하면 ai_chat_consents에 한 줄이 남고, 취소하면 지운다. 서버도 이 기록을 확인한다 */
export const ChatConsentApi = {
  async has(userId) {
    const { data } = await run(
      from('ai_chat_consents').select('user_id').eq('user_id', userId).maybeSingle(),
      tr('동의 여부를 확인하지 못했어요.')
    )
    return Boolean(data)
  },
  async agree(userId) {
    await run(
      from('ai_chat_consents').upsert([{ user_id: userId }], { onConflict: 'user_id', ignoreDuplicates: true }),
      tr('동의를 저장하지 못했어요.')
    )
  },
  async withdraw(userId) {
    await run(from('ai_chat_consents').delete().eq('user_id', userId), tr('동의를 취소하지 못했어요.'))
  },
}

/**
 * [계약] ai-chat 함수
 *   요청: { messages: [{ role: 'user'|'assistant', text }], lang: 'ko'|'en' }  lang은 답변할 언어
 *         건강 정보는 보내지 않는다. 서버가 로그인한 사람의 것을 직접 읽어 식당을 거르고, AI에는 넘기지 않는다.
 *   응답: { reply: string, picks: [{ id, reason }], suggestions: string[] }
 *
 * AI는 식당의 번호와 고른 이유만 준다. 이름, 인증, 나트륨은 여기서 우리 DB를 다시 읽어 채우므로
 * 없는 식당이나 폐업한 식당, 지어낸 수치가 화면에 나올 수 없다.
 */
export async function askChat(messages) {
  const { data, error } = await supabase.functions.invoke('ai-chat', {
    body: { lang: lang(), messages: recent(messages).map(({ role, text, picks }) => ({ role, text: withPicks(text, picks) })) },
  })
  if (error || !isText(data?.reply)) {
    throw new Error(tr('답변을 받지 못했어요.'))
  }

  // 번호가 숫자가 아니면 조회 전체가 실패하므로 먼저 거른다
  const picks = list(data.picks).filter((p) => /^\d{1,15}$/.test(p?.id)).slice(0, MAX_PICKS)
  const reasons = new Map(picks.map((p) => [String(p.id), isText(p.reason) ? p.reason : null]))
  const rows = reasons.size ? await RestaurantApi.listByIds([...reasons.keys()]) : []
  const byId = new Map(rows.map((r) => [String(r.id), r]))
  return {
    text: data.reply,
    picks: [...reasons].flatMap(([id, reason]) => (byId.has(id) ? [{ restaurant: byId.get(id), reason }] : [])),
    suggestions: [...new Set(list(data.suggestions).filter(isText))].slice(0, 3),
  }
}
