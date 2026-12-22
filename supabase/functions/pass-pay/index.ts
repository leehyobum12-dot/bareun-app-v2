// supabase/functions/pass-pay/index.ts — 광고 제거 이용권 결제 (화면은 src/domains/billing)
//
// 앱의 요청:  { action: 'order', plan } → { action: 'confirm', orderId, paymentKey, amount } → { action: 'refund', orderId }
// 결제사 알림: { eventType: 'PAYMENT_STATUS_CHANGED', data }
//
// 결제사 알림에는 로그인 토큰이 없어 verify_jwt를 끄고, 앱의 요청은 아래에서 로그인을 확인한다.
// 카드 번호는 토스페이먼츠 화면에서만 입력하며 이 서버를 거치지 않는다.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { confirmOrder, createOrder, handleWebhook, refundOrder } from './logic.js'
import { createToss } from './toss.ts'

const ORDER_COLUMNS = 'id, status, amount, days, payment_key, paid_at, starts_at, ends_at, refunded_amount'
const PROVIDERS = ['google', 'kakao']
const ACTIONS = { order: createOrder, confirm: confirmOrder, refund: refundOrder }

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

function createDb(admin: SupabaseClient) {
  const rpc = async (name: string, params: Record<string, unknown>) => {
    const { data, error } = await admin.rpc(name, params)
    if (error) throw error
    return data
  }
  return {
    create: (o: { userId: string; plan: string; amount: number; days: number }) =>
      rpc('create_pass_order', { p_user_id: o.userId, p_plan: o.plan, p_amount: o.amount, p_days: o.days }),
    async find(id: string, userId?: string) {
      let query = admin.from('pass_orders').select(ORDER_COLUMNS).eq('id', id)
      if (userId) query = query.eq('user_id', userId)
      const { data, error } = await query.maybeSingle()
      if (error) throw error
      return data
    },
    attach: (id: string, paymentKey: string) =>
      rpc('attach_pass_payment', { p_order_id: id, p_payment_key: paymentKey }),
    complete: (id: string) => rpc('complete_pass_order', { p_order_id: id }),
    cancel: (id: string, refunded: number) => rpc('cancel_pass_order', { p_order_id: id, p_refunded: refunded }),
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  try {
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') return json({ error: 'bad_request' }, 400)

    const secretKey = Deno.env.get('TOSS_SECRET_KEY')
    if (!secretKey) return json({ error: 'not_ready' }, 503)

    const url = Deno.env.get('SUPABASE_URL')!
    const auth = { persistSession: false, autoRefreshToken: false }
    const deps = {
      db: createDb(createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth })),
      toss: createToss(secretKey),
    }

    if (body.eventType) {
      if (body.eventType !== 'PAYMENT_STATUS_CHANGED') return json({ ok: true })
      const result = await handleWebhook(deps, body)
      return json(result.body, result.status)
    }

    if (!Object.hasOwn(ACTIONS, body.action)) return json({ error: 'bad_request' }, 400)
    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth,
    })
    const { data: { user } } = await client.auth.getUser()
    if (!user || !PROVIDERS.includes(user.app_metadata?.provider ?? '')) return json({ error: 'unauthorized' }, 401)

    const result = await ACTIONS[body.action as keyof typeof ACTIONS](deps, user.id, body)
    return json(result.body, result.status)
  } catch (error) {
    console.error('[pass-pay]', error instanceof Error ? error.message : (error as { code?: string })?.code)
    return json({ error: 'failed' }, 500)
  }
})
