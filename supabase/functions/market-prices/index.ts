// supabase/functions/market-prices/index.ts — 하루 한 번 공공 도매 시세를 받아 DB에 넣는다
//
// DB의 예약 작업(pg_cron)이 부른다. x-monitor-key가 Vault의 열쇠와 같아야 한다 (supabase/sql/owner_orders.sql)
// 자료: 공공데이터포털 15141809 "한국농수산식품유통공사_전국 공영도매시장 정산정보" (무료, 이용허락범위 제한 없음)
// 필요한 비밀 값: DATA_GO_KR_KEY (공공데이터포털의 일반 인증키, Encoding과 Decoding 모두 됨)
import { createClient } from '@supabase/supabase-js'
import { COLUMNS, plainKey, readPage, reasonOf, toDaily } from './logic.js'

const API = 'https://apis.data.go.kr/B552845/katSale/trades'
const MARKET = '110001' // 서울 가락시장. 시장을 섞으면 날마다 섞이는 비율이 달라 오르내림이 틀린다
const PAGE_SIZE = 1000
const MAX_PAGES = 15
const DAYS = 11 // 지난주와 견줄 수 있게. 어제부터 거꾸로 센다 (오늘 정산은 아직 끝나지 않았다)

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const dayOf = (daysAgo: number) => new Date(Date.now() + 9 * 3600_000 - daysAgo * 86400_000).toISOString().slice(0, 10)

async function fetchDay(key: string, day: string) {
  const all: Record<string, unknown>[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const query = new URLSearchParams({
      serviceKey: key, returnType: 'json', pageNo: String(page), numOfRows: String(PAGE_SIZE),
      'cond[trd_clcln_ymd::EQ]': day, 'cond[whsl_mrkt_cd::EQ]': MARKET, selectable: COLUMNS.join(','),
    })
    const res = await fetch(`${API}?${query}`, { signal: AbortSignal.timeout(20_000) })
    const text = await res.text()
    if (!res.ok) throw new Error(`시세 API HTTP ${res.status} ${reasonOf(text)}`)
    const { rows, total } = readPage(JSON.parse(text))
    all.push(...rows)
    if (!rows.length || all.length >= total) return all
  }
  throw new Error(`시세가 ${MAX_PAGES}쪽을 넘습니다 (${day})`)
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

    const key = plainKey(Deno.env.get('DATA_GO_KR_KEY'))
    if (!key) throw new Error('DATA_GO_KR_KEY가 없습니다')

    // 하루가 실패해도 나머지는 넣는다. 장이 쉬는 날은 0줄이다. 한꺼번에 부르면 초당 제한에 걸려 하루씩 받는다
    const results: PromiseSettledResult<Record<string, unknown>[]>[] = []
    for (let n = 1; n <= DAYS; n++) results.push(...await Promise.allSettled([fetchDay(key, dayOf(n))]))
    // fetch가 낸 오류에는 주소와 함께 인증키가 들어 있을 수 있어 가린다
    const failed = results.flatMap((r) => r.status === 'rejected'
      ? [String(r.reason?.message ?? r.reason).replaceAll(key, '***').replaceAll(encodeURIComponent(key), '***')] : [])
    // 품목을 대표하는 품종은 여러 날을 함께 보고 정한다. 날마다 바뀌면 지난주와 견줄 수 없다
    const rows = toDaily(results.flatMap((r) => r.status === 'fulfilled' ? r.value : []))
    // 제공처가 '정상'이라면서 빈 목록만 줄 때도 있어 까닭을 남긴다
    if (!rows.length && !failed.length) failed.push('시세 API가 정상으로 답했지만 자료가 0줄입니다')
    if (failed.length) console.error('[market-prices]', failed.join(' | '))
    if (!rows.length) return json({ saved: 0, failed }, 502)
    const { data: saved, error } = await admin.rpc('save_market_prices', { p_rows: rows })
    if (error) throw new Error(error.message)
    return json({ saved, failed })
  } catch (error) {
    console.error('[market-prices]', error instanceof Error ? error.message : 'error')
    return json({ error: 'failed' }, 500)
  }
})
