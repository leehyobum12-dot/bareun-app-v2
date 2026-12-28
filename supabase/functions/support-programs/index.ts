// supabase/functions/support-programs/index.ts — 소상공인 지원사업·혜택 목록을 받아 DB에 넣는다
//
// DB의 예약 작업(pg_cron)이 부른다. x-monitor-key가 Vault의 열쇠와 같아야 한다 (supabase/sql/support_programs.sql)
// 자료: 공공데이터포털 15113968 "행정안전부_대한민국 공공서비스(혜택) 정보" (무료, 이용허락범위 제한 없음)
// 필요한 비밀 값: DATA_GO_KR_KEY (market-prices와 같은 것)
import { createClient } from '@supabase/supabase-js'
import { plainKey, reasonOf } from '../_shared/publicData.js'
import { toPrograms } from './logic.js'

const API = 'https://api.odcloud.kr/api/gov24/v3/serviceList'
const PER_PAGE = 500
const MAX_PAGES = 10

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  let hide = (text: string) => text
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: allowed, error: keyError } = await admin.rpc('monitor_key_ok', { p_key: req.headers.get('x-monitor-key') ?? '' })
    if (keyError) throw new Error(keyError.message)
    if (!allowed) return json({ error: 'unauthorized' }, 401)

    const key = plainKey(Deno.env.get('DATA_GO_KR_KEY'))
    if (!key) throw new Error('DATA_GO_KR_KEY가 없습니다')
    hide = (text) => text.replaceAll(key, '***').replaceAll(encodeURIComponent(key), '***')

    const list: Record<string, unknown>[] = []
    for (let page = 1; ; page++) {
      if (page > MAX_PAGES) throw new Error('목록이 예상보다 깁니다')
      const query = new URLSearchParams({ serviceKey: key, page: String(page), perPage: String(PER_PAGE), 'cond[사용자구분::LIKE]': '소상공인' })
      const res = await fetch(`${API}?${query}`, { signal: AbortSignal.timeout(30_000) })
      const text = await res.text()
      if (!res.ok) throw new Error(`보조금24 API HTTP ${res.status} ${reasonOf(text)}`)
      const { data } = JSON.parse(text)
      if (!Array.isArray(data)) throw new Error(`보조금24 API ${reasonOf(text)}`)
      list.push(...data)
      if (data.length < PER_PAGE) break
    }
    const { data: saved, error } = await admin.rpc('save_support_programs', { p_rows: toPrograms(list) })
    if (error) throw new Error(error.message)
    return json({ received: list.length, saved })
  } catch (error) {
    console.error('[support-programs]', hide(error instanceof Error ? error.message : 'error'))
    return json({ error: 'failed' }, 500)
  }
})
