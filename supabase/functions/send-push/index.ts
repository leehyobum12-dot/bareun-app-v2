import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { readStatus, testText } from '../_shared/alerts.js'
import { dailyText } from '../_shared/daily.js'
import { sendSlack } from '../_shared/slack.ts'

const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY')
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY')

/** 급한 알림과 아침 요약을 하나씩 보내 두 채널의 연결을 함께 확인한다 */
async function testSlack(admin: any) {
  const [status, { data }] = await Promise.all([readStatus(admin), admin.rpc('daily_summary')])
  const results = await Promise.all([
    sendSlack(testText(status), { ring: true }),
    data ? sendSlack(`🔔 *[시험] 아침 요약은 이렇게 와요*\n\n${dailyText(data).text}`, { daily: true }) : 'off',
  ])
  return ['failed', 'ok'].find((r) => results.includes(r)) ?? 'off'
}

/* [CORS] 다른 함수와 동일 */
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

if (VAPID_PUBLIC && VAPID_PRIVATE) {
  webpush.setVapidDetails('mailto:admin@bareun.app', VAPID_PUBLIC, VAPID_PRIVATE)
}

Deno.serve(async (req) => {
  console.log('[send-push] 호출됨')

  /* Preflight */
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  /* ── [보안] 호출자 검증: admin 만 발송 가능 ── */
  const authHeader = req.headers.get('Authorization') ?? ''
  const { data: { user } } = await createClient(
    url, Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } }
  ).auth.getUser()
  console.log('[send-push] 호출자:', user?.id)

  if (!user) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: corsHeaders })
  }
  const { data: profile } = await admin
    .from('profiles').select('user_type').eq('id', user.id).single()
  console.log('[send-push] user_type:', profile?.user_type)
  if (profile?.user_type !== 'admin') {
    return new Response(JSON.stringify({ error: 'forbidden' }), { status: 403, headers: corsHeaders })
  }

  /* ── 발송 ── */
  // test: 관리자 모니터링 화면의 시험 알림. 슬랙으로도 보내 연결을 확인한다
  const { userIds, title, body, deeplink, test } = await req.json()
  console.log('[send-push] 수신자:', userIds, '제목:', title)

  const slack = test === true ? await testSlack(admin) : 'off'

  const { error: notiErr } = await admin.from('notifications').insert(
    userIds.map((uid:string) => ({ user_id: uid, title, body, deeplink, is_read: false }))
  )
  console.log('[send-push] notifications 기록:', notiErr?.message ?? 'ok')

  const { data: tokens, error: tokErr } = await admin
    .from('device_tokens').select('token, keys')
    .in('user_id', userIds).eq('platform', 'web')
  console.log('[send-push] tokens 수:', tokens?.length, '에러:', tokErr?.message ?? '없음')

  if (!tokens?.length) {
    return new Response(JSON.stringify({ sent: 0, total: 0, slack }), { status: 200, headers: corsHeaders })
  }

  const payload = JSON.stringify({ title, body, deeplink })
  const results = await Promise.allSettled(
    tokens.map(t => webpush.sendNotification({ endpoint: t.token, keys: t.keys }, payload))
  )
  console.log('[send-push] 발송 결과:', JSON.stringify(results.map(r => r.status === 'fulfilled' ? 'ok' : r.reason?.message)))

  const sent = results.filter(r => r.status === 'fulfilled').length
  return new Response(JSON.stringify({ sent, total: tokens.length, slack }), { status: 200, headers: corsHeaders })
})