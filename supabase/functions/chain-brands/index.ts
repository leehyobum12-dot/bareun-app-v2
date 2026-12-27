// supabase/functions/chain-brands/index.ts — 공정거래위원회에 등록된 외식 브랜드 이름을 받아 DB에 넣는다
//
// DB의 예약 작업(pg_cron)이 부른다. x-monitor-key가 Vault의 열쇠와 같아야 한다 (supabase/sql/store_kinds.sql)
// 자료: 공공데이터포털 15125467 "공정거래위원회_가맹정보_브랜드 목록 정보 제공 서비스" (무료, 이용허락범위 제한 없음)
// 필요한 비밀 값: DATA_GO_KR_KEY (market-prices와 같은 것)
import { createClient } from '@supabase/supabase-js'
import { plainKey, reasonOf } from '../market-prices/logic.js'
import { foodBrands, readBrands } from './logic.js'

const API = 'https://apis.data.go.kr/1130000/FftcBrandRlsInfo2_Service/getBrandinfo'
const ROWS = 1000
const MAX_PAGES = 40
const ENOUGH = 3000 // 외식 브랜드는 만 개 안팎이다. 이보다 적으면 그해 자료가 아직 덜 올라온 것이다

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
    // fetch가 낸 오류에는 주소와 함께 인증키가 들어 있을 수 있어 가린다
    hide = (text) => text.replaceAll(key, '***').replaceAll(encodeURIComponent(key), '***')

    const ask = async (year: number, page: number) => {
      const query = new URLSearchParams({ serviceKey: key, pageNo: `${page}`, numOfRows: `${ROWS}`, resultType: 'json', jngBizCrtraYr: `${year}` })
      const res = await fetch(`${API}?${query}`, { signal: AbortSignal.timeout(30_000) })
      const text = await res.text()
      if (!res.ok || !text.trim().startsWith('{')) throw new Error(`가맹정보 API HTTP ${res.status} ${reasonOf(text)}`)
      return readBrands(JSON.parse(text))
    }

    // 올해 자료부터 보고, 아직 덜 올라왔으면 한 해씩 뒤로 간다
    const thisYear = new Date().getFullYear()
    const tried: string[] = []
    for (const year of [thisYear, thisYear - 1, thisYear - 2]) {
      const rows: Record<string, string>[] = []
      let total = 0
      for (let page = 1; page <= MAX_PAGES; page++) {
        const got = await ask(year, page)
        rows.push(...got.rows)
        total = got.total
        if (!got.rows.length || rows.length >= total) break
      }
      const brands = foodBrands(rows)
      tried.push(`${year}: ${rows.length}/${total}, 외식 ${brands.length}`)
      if (rows.length < total || brands.length < ENOUGH) continue
      const { data: saved, error } = await admin.rpc('save_ftc_brands', { p_rows: brands })
      if (error) throw new Error(error.message)
      return json({ saved, year, tried })
    }
    throw new Error(`쓸 만한 자료가 없습니다 (${tried.join(' / ')})`)
  } catch (error) {
    console.error('[chain-brands]', hide(error instanceof Error ? error.message : 'error'))
    return json({ error: 'failed' }, 500)
  }
})
