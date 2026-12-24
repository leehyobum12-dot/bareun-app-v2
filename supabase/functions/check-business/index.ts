// supabase/functions/check-business/index.ts — 사장님 신청의 사업자 정보가 맞는지 국세청에 묻는다
//
// 관리자만 심사 화면에서 부른다. 신청 번호만 받고 나머지는 DB에서 읽어, 엉뚱한 사람을 조회하는 데 쓸 수 없다.
// 자료: 공공데이터포털 15081808 "국세청_사업자등록정보 진위확인 및 상태조회 서비스" (무료, 활용신청 필요)
// 필요한 비밀 값: DATA_GO_KR_KEY (시세와 같은 인증키)
import { createClient } from '@supabase/supabase-js'
import { plainKey } from '../market-prices/logic.js'
import { readAnswer, toRequest } from './logic.js'

const API = Deno.env.get('NTS_API_URL') ?? 'https://api.odcloud.kr/api/nts-businessman/v1/validate'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const options = { auth: { persistSession: false, autoRefreshToken: false } }
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      ...options, global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    // 2단계 인증까지 마친 관리자인지 DB가 판단한다
    const { data: isAdmin } = await caller.rpc('is_admin')
    if (isAdmin !== true) return json({ error: 'forbidden' }, 403)

    const { id } = await req.json().catch(() => ({}))
    if (typeof id !== 'string') return json({ error: 'bad_request' }, 400)
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, options)
    const { data: v, error: readError } = await admin.from('owner_verifications')
      .select('biz_reg_number, updated_at, owner_checks ( owner_name, opened_on )')
      .eq('id', id).eq('status', 'pending').maybeSingle()
    if (readError) throw new Error(readError.message)
    // 신청 하나에 확인 기록이 하나라 객체로 온다
    const checks = v?.owner_checks as unknown as { owner_name: string | null; opened_on: string | null } | null
    if (!v || !checks?.owner_name || !checks.opened_on) return json({ error: 'nothing_to_check' }, 409)

    const key = plainKey(Deno.env.get('DATA_GO_KR_KEY'))
    if (!key) return json({ error: 'not_ready' }, 503)
    let result: string | null = null
    try {
      const res = await fetch(`${API}?serviceKey=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(toRequest({ number: v.biz_reg_number, ownerName: checks.owner_name, openedOn: checks.opened_on })),
        signal: AbortSignal.timeout(15_000),
      })
      // 활용신청을 하지 않은 키
      if (res.status === 401 || res.status === 403) {
        console.error('[check-business] 국세청이 인증키를 거절함', res.status)
        return json({ error: 'not_ready' }, 503)
      }
      if (res.ok) result = readAnswer(await res.json(), v.biz_reg_number)
      if (!result) console.error('[check-business] 알 수 없는 답', res.status)
    } catch (error) {
      // 오류 글에는 주소와 인증키가 들어 있을 수 있어 종류만 남긴다
      console.error('[check-business] 국세청 연결 실패', error instanceof Error ? error.name : 'error')
    }
    if (!result) return json({ error: 'nts_failed' }, 502)

    const { data: saved, error: saveError } = await admin.rpc('save_nts_result', {
      p_verification_id: id, p_seen_at: v.updated_at, p_result: result,
    })
    if (saveError) throw new Error(saveError.message)
    if (!saved) return json({ error: 'changed' }, 409)
    return json({ result })
  } catch (error) {
    console.error('[check-business]', error instanceof Error ? error.message : 'error')
    return json({ error: 'failed' }, 500)
  }
})
