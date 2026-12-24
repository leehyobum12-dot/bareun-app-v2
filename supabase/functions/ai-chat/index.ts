// supabase/functions/ai-chat/index.ts — AI 채팅 (계약은 src/domains/chat/api/chat.api.js)
//
// 1. 구글·카카오 로그인과 AI 이용 동의를 확인한다
// 2. 병, 약, 증상 이야기면 AI를 부르지 않고 정해 둔 문구로 답한다 (guard.js)
// 3. 어느 지역에서 찾을지 정한다. 모르면 AI를 부르지 않고 되묻는다
// 4. 오늘 쓴 질문 수를 센다 (한 사람 한도, 전체 한도)
// 5. 그 지역의 식당에서 후보를 고르고, 내 질환에서 피할 항목과 겹치는 식당은 뺀다
// 6. AI에는 대화와 식당 후보만 보낸다. 건강 설정, 이름, 이메일, 위치는 보내지 않는다
//
// 질문 내용은 저장하지도 로그에 남기지도 않는다.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { askAi, FreeLimitError } from './ai.ts'
import { guardQuestion, withoutHealthTalk } from './guard.js'
import { askRegion, buildPrompt, pickCandidates, planRegions, readAnswer, readLang, readMessages, readRegions, withoutAvoided } from './logic.js'

const PROVIDERS = ['google', 'kakao']
const PAGE = 1000
const COLUMNS = 'id, store_name, biz_type, region, province, sigungu, emd, main_menu, low_sodium_menu, certs, avoid_tags'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const say = (reply: string) => json({ reply, picks: [], suggestions: [] })

const LIMIT_REPLY = {
  ko: {
    user: '오늘 물어보실 수 있는 횟수를 모두 쓰셨어요. 내일 오전 9시부터 다시 물어보실 수 있어요. 지도와 목록은 그대로 쓰실 수 있어요.',
    total: '오늘은 질문이 많아 AI 답변을 잠시 쉬어요. 내일 오전 9시부터 다시 물어보실 수 있어요. 지도와 목록은 그대로 쓰실 수 있어요.',
  },
  en: {
    user: 'You have used all your questions for today. You can ask again from 9 a.m. tomorrow (Korea time). The map and list still work.',
    total: 'AI is resting because there were many questions today. You can ask again from 9 a.m. tomorrow (Korea time). The map and list still work.',
  },
}

const limit = (name: string, fallback: number) => {
  const n = Number(Deno.env.get(name))
  return Number.isInteger(n) && n > 0 ? n : fallback
}

type Region = { province: string; sigungu: string | null }

async function publicRestaurants(client: SupabaseClient, regions: Region[]) {
  // 값은 store_regions가 준 이름이다. '중구'는 여러 도시에 있어 시·도와 함께 비교한다
  const inRegions = regions.map((r) => (r.sigungu ? `and(province.eq."${r.province}",sigungu.eq."${r.sigungu}")` : `province.eq."${r.province}"`)).join(',')
  const all: Record<string, unknown>[] = []
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await client.from('restaurants').select(COLUMNS)
      .eq('is_verified', true).eq('is_closed', false).or(inRegions).order('id').range(start, start + PAGE - 1)
    if (error) throw error
    all.push(...data)
    if (data.length < PAGE) return all
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  // 한도를 하나 쓴 뒤 답하지 못한 횟수. 관리자 화면의 실패율에 쓰며, 세지 못해도 응답은 그대로 보낸다
  let countFailure = async () => {}
  let lang: 'ko' | 'en' = 'ko'

  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const auth = { persistSession: false, autoRefreshToken: false }
    // 이 사람의 권한으로 읽는다. 남의 건강 정보나 공개 전 식당은 DB 규칙이 막는다
    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth,
    })
    const { data: { user } } = await client.auth.getUser()
    if (!user || !PROVIDERS.includes(user.app_metadata?.provider ?? '')) return json({ error: 'unauthorized' }, 401)

    const body = await req.json().catch(() => null)
    lang = readLang(body)
    const conversation = readMessages(body)
    if (!conversation) return json({ error: 'bad_request' }, 400)

    const { data: consent, error: consentError } = await client
      .from('ai_chat_consents').select('user_id').eq('user_id', user.id).maybeSingle()
    if (consentError) throw consentError
    if (!consent) return json({ error: 'consent_required' }, 403)

    const fixed = guardQuestion(conversation, lang)
    if (fixed) return json(fixed)
    const messages = withoutHealthTalk(conversation)

    const { data: index, error: indexError } = await client.rpc('store_regions')
    if (indexError) throw indexError
    const chosen = readRegions(body)
    const { read, home } = planRegions(index, chosen, messages)
    if (!read.length) return json(askRegion(index, chosen, lang))

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth })
    const { data: quota, error: quotaError } = await admin.rpc('use_ai_chat_quota', {
      p_user_id: user.id,
      p_user_limit: limit('AI_CHAT_USER_DAILY_LIMIT', 20),
      p_total_limit: limit('AI_CHAT_TOTAL_DAILY_LIMIT', 150),
    })
    if (quotaError) throw quotaError
    if (quota !== 'ok') return say(quota === 'user' ? LIMIT_REPLY[lang].user : LIMIT_REPLY[lang].total)

    countFailure = async () => {
      try { await admin.rpc('count_ai_chat_failure') } catch { /* 통계만 빠진다 */ }
    }

    const [restaurants, health] = await Promise.all([
      publicRestaurants(client, read),
      client.from('user_health').select('diseases').eq('id', user.id).maybeSingle(),
    ])
    if (health.error) throw health.error
    const candidates = pickCandidates(withoutAvoided(restaurants, health.data?.diseases), messages, { home })

    const answer = readAnswer(await askAi(buildPrompt(candidates, lang, home), messages), candidates, lang)
    if (answer) return json(answer)
    await countFailure()
    return json({ error: 'bad_answer' }, 502)
  } catch (error) {
    await countFailure()
    if (error instanceof FreeLimitError) return say(LIMIT_REPLY[lang].total)
    console.error('[ai-chat]', error instanceof Error ? error.message : (error as { code?: string })?.code)
    return json({ error: 'failed' }, 500)
  }
})
