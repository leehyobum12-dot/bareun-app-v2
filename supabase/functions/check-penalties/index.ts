// supabase/functions/check-penalties/index.ts — 동네 손맛에 소개할 식당의 행정처분 기록을 식약처 공개 자료에서 찾아본다
//
// DB의 예약 작업이 30분마다, 조회할 식당이 있을 때만 부른다. x-monitor-key가 Vault의 열쇠와 같아야 한다 (supabase/sql/local_auto_check.sql)
// 소개할지는 여기서 정하지 않는다. 결과만 넘기면 DB의 save_local_check가 정한다.
// 자료: 식품안전나라 I2500 "인허가 업소 정보", I2630 "행정처분결과(식품접객업)" (무료, 하루 1,000번)
// 필요한 비밀 값: FOODSAFETY_KEY (식품안전나라의 인증키. 두 자료 모두 이용신청이 필요하다)
import { createClient } from '@supabase/supabase-js'
import { licensesOf, penaltiesOf, readAnswer, searchWord } from './logic.js'

const API = Deno.env.get('FOODSAFETY_API_URL') ?? 'https://openapi.foodsafetykorea.go.kr/api'
const QUEUE_SIZE = 10
const PAGE = 1000 // 한 번에 받을 수 있는 가장 많은 줄
const MAX_PAGES = 3 // '식당'처럼 흔한 말로만 찾을 수 있는 이름은 관리자가 본다

type Store = { id: number; store_name: string; road_name: string | null; lot_num: string | null; licensed_on: string }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

async function ask(key: string, service: string, from: number, to: number, filter = '') {
  let text: string
  try {
    const res = await fetch(`${API}/${encodeURIComponent(key)}/${service}/json/${from}/${to}${filter}`, { signal: AbortSignal.timeout(15_000) })
    text = await res.text()
  } catch (error) {
    // 오류 글에는 주소와 함께 인증키가 들어 있을 수 있어 종류만 남긴다
    throw new Error(`식품안전나라 ${service} ${error instanceof Error ? error.name : 'error'}`)
  }
  let body: unknown
  try { body = JSON.parse(text) } catch { throw new Error(`식품안전나라 ${service} 형식 다름`) }
  return readAnswer(body, service)
}

async function checkOne(key: string, store: Store) {
  const word = searchWord(store.store_name)
  if (!word) return { result: 'unmatched', records: [] }
  const rows: Record<string, string>[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const found = await ask(key, 'I2500', page * PAGE + 1, (page + 1) * PAGE, `/BSSH_NM=${encodeURIComponent(word)}`)
    if (found.total > MAX_PAGES * PAGE) return { result: 'unmatched', records: [] }
    rows.push(...found.rows)
    if (!found.rows.length || rows.length >= found.total) break
  }
  const licenses = licensesOf(store, rows)
  if (!licenses.length) return { result: 'unmatched', records: [] }
  const records = []
  for (const license of licenses) records.push(...penaltiesOf(license, (await ask(key, 'I2630', 1, PAGE, `/LCNS_NO=${encodeURIComponent(license)}`)).rows))
  return { result: records.length ? 'found' : 'clear', records }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: allowed, error: keyError } = await admin.rpc('monitor_key_ok', { p_key: req.headers.get('x-monitor-key') ?? '' })
    if (keyError) throw new Error(keyError.message)
    if (!allowed) return json({ error: 'unauthorized' }, 401)
    const key = Deno.env.get('FOODSAFETY_KEY')?.trim()
    if (!key) return json({ error: 'not_ready' }, 503)

    // 처분 자료가 통째로 비어 있으면 모든 식당이 '처분 없음'으로 보인다. 한 줄이라도 오는지 먼저 본다.
    // 인증키나 이용신청에 문제가 있어도 여기서 멈춘다
    if (!(await ask(key, 'I2630', 1, 1)).rows.length) throw new Error('식품안전나라 I2630 자료가 비어 있음')

    const { data: queue, error: queueError } = await admin.rpc('local_check_queue', { p_limit: QUEUE_SIZE })
    if (queueError) throw new Error(queueError.message)
    const done: Record<string, number> = {}
    for (const store of (queue ?? []) as Store[]) {
      let outcome = 'failed'
      try {
        const { result, records } = await checkOne(key, store)
        const { data, error } = await admin.rpc('save_local_check', { p_id: store.id, p_result: result, p_records: records })
        if (error) throw new Error(error.message)
        outcome = data
      } catch (error) {
        console.error('[check-penalties]', error instanceof Error ? error.message : 'error')
      }
      done[outcome] = (done[outcome] ?? 0) + 1
    }
    console.log('[check-penalties]', JSON.stringify(done))
    return json({ done })
  } catch (error) {
    console.error('[check-penalties]', error instanceof Error ? error.message : 'error')
    return json({ error: 'failed' }, 500)
  }
})
