// supabase/functions/_shared/member.ts — 바깥 서비스를 부르는 함수의 공통 처리
//
// 구글·카카오로 로그인한 회원인지와 오늘 쓴 횟수를 확인한 다음에만 본문(run)을 실행한다.
import { createClient } from 'npm:@supabase/supabase-js@^2'

const PROVIDERS = ['google', 'kakao']

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

type Limits = { name: string; userLimit: number; totalLimit: number }

/** parse가 null을 돌려주면 400. 횟수는 올바른 요청만 센다 */
export function serveMember<T>(
  { name, userLimit, totalLimit }: Limits,
  parse: (body: unknown) => T | null,
  run: (input: T) => Promise<Response>,
) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
    if (req.method !== 'POST') return json({ error: 'POST 요청만 허용됩니다.' }, 405)
    try {
      const url = Deno.env.get('SUPABASE_URL')!
      const auth = { persistSession: false, autoRefreshToken: false }
      const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
        global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth,
      })
      const { data: { user } } = await client.auth.getUser()
      if (!user || !PROVIDERS.includes(user.app_metadata?.provider ?? '')) {
        return json({ error: '로그인이 필요합니다.' }, 401)
      }

      const input = parse(await req.json().catch(() => null))
      if (input === null) return json({ error: '요청 내용이 올바르지 않습니다.' }, 400)

      const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth })
      const { data: allowed, error } = await admin.rpc('use_api_quota', {
        p_user_id: user.id, p_name: name, p_user_limit: userLimit, p_total_limit: totalLimit,
      })
      if (error) throw error
      if (!allowed) return json({ error: '오늘 사용할 수 있는 횟수를 넘었습니다.' }, 429)

      return await run(input)
    } catch (error) {
      // 위치나 주소가 섞일 수 있어 요청 내용은 기록하지 않는다
      console.error(`[${name}]`, error instanceof Error ? error.name : (error as { code?: string })?.code)
      return json({ error: '잠시 후 다시 시도해 주세요.' }, 500)
    }
  })
}
