// supabase/functions/market-prices/index.ts — 하루 한 번 공공 도매 시세를 받아 DB에 넣는다
//
// DB의 예약 작업(pg_cron)이 부른다. x-monitor-key가 Vault의 열쇠와 같아야 한다 (supabase/sql/owner_orders.sql)
// 자료: 공공데이터포털 15156057 "한국농수산식품유통공사_일별 도,소매 가격정보" (무료, 이용허락범위 제한 없음)
// 필요한 비밀 값: DATA_GO_KR_KEY (공공데이터포털의 일반 인증키, Encoding과 Decoding 모두 됨)
import { createClient } from '@supabase/supabase-js'
import { CATEGORIES, plainKey, readPage, reasonOf, toDaily } from './logic.js'

const API = 'https://apis.data.go.kr/B552845/perDay/price'
const PAGE_SIZE = 1000
const MAX_PAGES = 10
const DAYS = 9 // 처음 받을 때도 지난주와 견줄 수 있게

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const ymd = (daysAgo: number) =>
  new Date(Date.now() + 9 * 3600_000 - daysAgo * 86400_000).toISOString().slice(0, 10).replaceAll('-', '')

async function fetchCategory(key: string, category: string) {
  const all: Record<string, unknown>[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const query = new URLSearchParams({
      serviceKey: key, returnType: 'json', pageNo: String(page), numOfRows: String(PAGE_SIZE),
      'cond[exmn_ymd::GTE]': ymd(DAYS), 'cond[exmn_ymd::LTE]': ymd(0), 'cond[ctgry_cd::EQ]': category,
    })
    const res = await fetch(`${API}?${query}`, { signal: AbortSignal.timeout(20_000) })
    const text = await res.text()
    if (!res.ok) throw new Error(`시세 API HTTP ${res.status} ${reasonOf(text)}`)
    const { rows, total } = readPage(JSON.parse(text))
    all.push(...rows)
    if (!rows.length || all.length >= total) return all
  }
  throw new Error(`시세가 ${MAX_PAGES}쪽을 넘습니다 (부류 ${category})`)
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

    // 한 부류가 실패해도 나머지는 넣는다
    const results = await Promise.allSettled(CATEGORIES.map(async (c) => toDaily(await fetchCategory(key, c))))
    // fetch가 낸 오류에는 주소와 함께 인증키가 들어 있을 수 있어 가린다
    const failed = results.flatMap((r) => r.status === 'rejected'
      ? [String(r.reason?.message ?? r.reason).replaceAll(key, '***').replaceAll(encodeURIComponent(key), '***')] : [])
    const rows = results.flatMap((r) => r.status === 'fulfilled' ? r.value : [])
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
