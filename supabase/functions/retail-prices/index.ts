// supabase/functions/retail-prices/index.ts — 마트에서 파는 공산품의 평균 가격을 받아 DB에 넣는다
//
// DB의 예약 작업(pg_cron)이 부른다. x-monitor-key가 Vault의 열쇠와 같아야 한다 (supabase/sql/retail_prices.sql)
// 자료: 공공데이터포털 15158701 "한국소비자원_생필품 가격 정보_GW" (무료, 출처표시)
// 필요한 비밀 값: DATA_GO_KR_KEY (market-prices와 같은 것)
import { createClient } from '@supabase/supabase-js'
import { plainKey, reasonOf } from '../market-prices/logic.js'
import { fridays, isMart, pickGoods, readRows, toRetail } from './logic.js'

const API = 'https://apis.data.go.kr/B551919/ProductPriceInfoService'
const WEEKS = 6     // 조사가 명절 등으로 늦어도 찾을 수 있게
const AT_ONCE = 3   // 초당 제한에 걸리지 않게 조금씩 부른다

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

    const ask = async (path: string, columns: string[], params: Record<string, string> = {}) => {
      const query = new URLSearchParams({ [path.endsWith('.do') ? 'ServiceKey' : 'serviceKey']: key, ...params })
      const res = await fetch(`${API}/${path}?${query}`, { signal: AbortSignal.timeout(20_000) })
      const text = await res.text()
      if (!res.ok) throw new Error(`소비자원 API HTTP ${res.status} ${reasonOf(text)}`)
      return readRows(text, columns)
    }
    const pricesOf = (goodId: string, day: string) =>
      ask('getProductPriceInfoSvc', ['goodId', 'entpId', 'goodPrice', 'plusoneYn'], { goodInspectDay: day, goodId })

    const [products, stores] = await Promise.all([
      ask('getProductInfoSvc.do', ['goodId', 'goodName', 'goodSmlclsCode', 'goodTotalCnt', 'goodTotalDivCode']),
      ask('getStoreInfoSvc.do', ['entpId', 'entpTypeCode']),
    ])
    const items = pickGoods(products)
    const goods = items.flatMap((item) => item.goods)
    const marts = new Set(stores.filter(isMart).map((s) => s.entpId))
    if (!goods.length || !marts.size) throw new Error('소비자원 상품이나 매장 목록이 비어 있습니다')

    // 조사한 날은 상품 하나로 찾는다. 그 상품만 빠졌을 수 있어 세 개까지 본다
    let day = ''
    for (const friday of fridays(Date.now(), WEEKS)) {
      for (const good of goods.slice(0, 3)) if (!day && (await pricesOf(good.goodId, friday)).length) day = friday
      if (day) break
    }
    if (!day) throw new Error(`최근 ${WEEKS}주 안에 조사한 가격이 없습니다`)

    const prices = new Map<string, Record<string, string>[]>()
    const failed: string[] = []
    for (let i = 0; i < goods.length; i += AT_ONCE) {
      await Promise.all(goods.slice(i, i + AT_ONCE).map(async (good) => {
        try { prices.set(good.goodId, await pricesOf(good.goodId, day)) }
        catch (error) { failed.push(hide(`${good.goodName}: ${error instanceof Error ? error.message : error}`)) }
      }))
    }
    // 일부만 받은 날에는 평균이 달라지므로 넣지 않고 지난 가격을 그대로 둔다
    if (failed.length) {
      console.error('[retail-prices]', failed.join(' | '))
      return json({ saved: 0, day, failed }, 502)
    }
    const rows = toRetail(items, prices, marts, `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`)
    const missing = items.map((item) => item.names[0]).filter((name) => !rows.some((row) => row.item === name))
    if (missing.length) console.warn('[retail-prices] 가격을 내지 못한 품목:', missing.join(', '))
    const { data: saved, error } = await admin.rpc('save_retail_prices', { p_rows: rows })
    if (error) throw new Error(error.message)
    return json({ saved, day, missing })
  } catch (error) {
    console.error('[retail-prices]', hide(error instanceof Error ? error.message : 'error'))
    return json({ error: 'failed' }, 500)
  }
})
