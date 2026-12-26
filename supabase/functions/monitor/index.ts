// supabase/functions/monitor/index.ts — 5분마다 서비스가 살아 있는지 보고, 문제가 생기면 관리자에게 알린다
//
// POST: DB의 예약 작업(pg_cron)이 부른다. x-monitor-key가 Vault의 열쇠와 같아야 한다 (supabase/sql/monitoring.sql)
//       {"daily": true}를 함께 보내면 점검 대신 아침 요약을 슬랙으로 보낸다 (supabase/sql/slack_summary.sql)
// GET:  누구나 부를 수 있다. DB와 점검이 살아 있는지만 답한다 (.github/workflows/uptime.yml)
//
// 문제인지 판단하는 규칙은 DB의 monitor_save에 있다. 여기서는 재고, 알리기만 한다.
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { alertText, isUrgent, KINDS, readFacts, securityText } from '../_shared/alerts.js'
import { dailyText } from '../_shared/daily.js'
import { sendSlack } from '../_shared/slack.ts'

const SITE = 'https://bareun-restaurant.shop'
const TIMEOUT_MS = 10_000
const STALE_SECONDS = 20 * 60 // 5분마다 하는 점검이 이만큼 없으면 멈춘 것으로 본다

const url = Deno.env.get('SUPABASE_URL')!
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

type Check = { target: string; ok: boolean; ms: number; status: number } // status 0: 답을 받지 못함
type Kind = keyof typeof KINDS

async function check(target: string, address: string, init: RequestInit, works: (body: string) => boolean): Promise<Check> {
  const start = performance.now()
  let [ok, status] = [false, 0]
  try {
    const res = await fetch(address, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
    const body = await res.text()
    status = res.status
    ok = res.ok && works(body)
  } catch { /* 연결하지 못했거나 너무 오래 걸렸다 */ }
  return { target, ok, ms: Math.round(performance.now() - start), status }
}

/** 손님이 쓰는 길을 그대로 지나간다 */
const checkAll = () => Promise.all([
  check('site', `${SITE}/?check=${Date.now()}`, { headers: { 'User-Agent': 'bareun-monitor' } }, (b) => b.includes('id="root"')),
  check('data', `${url}/rest/v1/restaurants?select=id&is_verified=eq.true&is_closed=eq.false&limit=1`,
    { headers: { apikey: anonKey, Origin: SITE } }, (b) => b.includes('"id"')),
  check('login', `${url}/auth/v1/health`, { headers: { apikey: anonKey } }, () => true),
  check('chat', `${url}/functions/v1/ai-chat`, { method: 'OPTIONS' }, () => true),
])

/** 관리자의 앱 안 알림 목록에 남기고, 급하면 알림을 켠 기기도 울린다 */
async function notifyAdmins(title: string, body: string, ring: boolean, deeplink = '/admin/status') {
  const { data: admins, error } = await admin.from('profiles').select('id').eq('user_type', 'admin')
  if (error) throw error
  const ids = admins.map((a) => a.id)
  if (!ids.length) return
  const message = { title, body, deeplink }
  const { error: saveError } = await admin.from('notifications').insert(ids.map((user_id) => ({ user_id, ...message, is_read: false })))
  if (saveError) console.error('[monitor] 알림 저장', saveError.code)
  if (!ring) return

  const [publicKey, privateKey] = [Deno.env.get('VAPID_PUBLIC_KEY'), Deno.env.get('VAPID_PRIVATE_KEY')]
  if (!publicKey || !privateKey) return console.error('[monitor] VAPID 키가 없습니다')
  webpush.setVapidDetails('mailto:admin@bareun.app', publicKey, privateKey)
  const { data: devices } = await admin.from('device_tokens').select('token, keys').in('user_id', ids).eq('platform', 'web')
  const results = await Promise.allSettled((devices ?? []).map((d) =>
    webpush.sendNotification({ endpoint: d.token, keys: d.keys }, JSON.stringify(message), { urgency: 'high', timeout: TIMEOUT_MS })))
  console.log('[monitor] 알림', title, results.map((r) => r.status === 'fulfilled' ? 'ok' : r.reason?.statusCode ?? 'error').join(','))
}

/** 낯선 접속과 새로 열린 권한. 여기서 실패해도 서비스 점검은 그대로 한다 */
async function checkSecurity() {
  const { data, error } = await admin.rpc('security_sweep')
  if (error) return console.error('[monitor] 보안 점검', error.code)
  const found = securityText(data)
  if (!found) return
  await Promise.all([
    sendSlack(found.text, { ring: found.ring }),
    notifyAdmins(found.title, '내가 한 일이 맞는지 눌러서 확인하세요.', found.ring, '/admin/security'),
  ])
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'GET') {
      const { data: age, error } = await admin.rpc('monitor_age')
      if (error) throw error
      const ok = age !== null && age < STALE_SECONDS
      return json({ ok, age }, ok ? 200 : 503)
    }
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

    const { data: allowed, error: keyError } = await admin.rpc('monitor_key_ok', { p_key: req.headers.get('x-monitor-key') ?? '' })
    if (keyError) throw keyError
    if (!allowed) return json({ error: 'unauthorized' }, 401)

    const { daily } = await req.json().catch(() => ({}))
    if (daily === true) {
      const { data, error } = await admin.rpc('daily_summary')
      if (error) throw error
      const { text, ring } = dailyText(data)
      return json({ slack: await sendSlack(text, { ring, daily: true }) })
    }

    const checks = await checkAll()
    const { data: changes, error } = await admin.rpc('monitor_save', { p_checks: checks })
    if (error) throw error
    for (const { kind, state } of changes as { kind: Kind; state: 'started' | 'ended' }[]) {
      const title = KINDS[kind]?.[state]
      if (!title) continue // 끝났다고 알릴 필요가 없는 것
      const ring = isUrgent(kind, state)
      const facts = { ...await readFacts(admin, kind), check: checks.find((c) => c.target === kind) }
      await Promise.all([
        sendSlack(alertText(kind, state, facts)!, { ring }),
        notifyAdmins(title, state === 'started' ? KINDS[kind].effect : '눌러서 모니터링 화면을 확인하세요.', ring),
      ])
    }
    await checkSecurity().catch((e) => console.error('[monitor] 보안 알림', e instanceof Error ? e.message : e?.code))
    return json({ checks, changes })
  } catch (error) {
    console.error('[monitor]', error instanceof Error ? error.message : (error as { code?: string })?.code)
    return json({ ok: false }, 503)
  }
})
