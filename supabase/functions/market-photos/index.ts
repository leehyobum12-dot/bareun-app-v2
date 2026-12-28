// supabase/functions/market-photos/index.ts — 가게 물건 거래와 사장님 소식에서 어느 글에도 남지 않은 사진 파일을 지운다
//
// DB의 예약 작업(pg_cron)이 하루에 한 번 부른다. x-monitor-key가 Vault의 열쇠와 같아야 한다 (supabase/sql/owner_market.sql, owner_feed.sql)
// owner_feed.sql을 실행한 다음에 배포한다. 그 전에 배포하면 소식 사진을 묻다가 실패한다
import { createClient } from '@supabase/supabase-js'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: allowed, error: keyError } = await admin.rpc('monitor_key_ok', { p_key: req.headers.get('x-monitor-key') ?? '' })
    if (keyError) throw new Error(keyError.message)
    if (!allowed) return json({ error: 'unauthorized' }, 401)

    let count = 0
    for (const bucket of ['market_photos', 'news_photos']) {
      const { data: names, error } = await admin.rpc(`${bucket}_to_clear`)
      if (error) throw new Error(error.message)
      if (!names.length) continue
      const { data: removed, error: removeError } = await admin.storage.from(bucket).remove(names)
      if (removeError) throw new Error(removeError.message)
      count += removed.length
    }
    return json({ removed: count })
  } catch (error) {
    console.error('[market-photos]', error instanceof Error ? error.message : 'error')
    return json({ error: 'failed' }, 500)
  }
})
