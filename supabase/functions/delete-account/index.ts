// supabase/functions/delete-account/index.ts
//
// [v3.2] 회원 탈퇴 Edge Function (단일 트랜잭션)
//
// 역할:
//   1. JWT 검증 (Anon Key)
//   2. Service Role로 내 서류와 밥 일기 사진을 모두 삭제
//   3. Service Role로 비즈니스 데이터 정리
//   4. Auth Admin API로 auth.users 삭제 (CASCADE 자동 발동)
//
// 출처: Supabase Auth Admin API
// https://supabase.com/docs/reference/javascript/auth-admin-deleteuser

import { createClient } from 'npm:@supabase/supabase-js@^2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

/** 자세한 원인은 로그에만 남기고 화면에는 쉬운 안내를 보낸다 */
const stopOn = (error: { message: string } | null) => {
  if (!error) return
  console.error('delete-account 중단:', error.message)
  throw new Error('탈퇴를 마치지 못했습니다. 잠시 후 다시 시도해 주세요.')
}

Deno.serve(async (req) => {
  // CORS Preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'POST 요청만 허용됩니다.' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      throw new Error('로그인이 필요합니다.')
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      throw new Error('Supabase 환경 변수가 설정되지 않았습니다.')
    }

    // ─────────────────────────────────────────────
    // Step 1: JWT 검증 (Anon Key 사용)
    // ─────────────────────────────────────────────
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: { user }, error: userError } = await userClient.auth.getUser()
    if (userError || !user) {
      throw new Error('유효하지 않은 사용자 토큰입니다.')
    }

    // 관리자 계정 방어
    const { data: profile, error: profileError } = await userClient
      .from('profiles')
      .select('user_type')
      .eq('id', user.id)
      .maybeSingle()
    stopOn(profileError)

    if (profile?.user_type === 'admin') {
      throw new Error('관리자 계정은 탈퇴할 수 없습니다.')
    }

    // ─────────────────────────────────────────────
    // Step 2: Service Role 클라이언트 준비
    // ─────────────────────────────────────────────
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    // ─────────────────────────────────────────────
    // Step A: 서류와 밥 일기 사진 삭제
    // 심사에 내지 않고 올리기만 한 파일도 남지 않도록 내 폴더를 통째로 비운다.
    // 하나라도 실패하면 탈퇴를 멈춘다. 계정이 먼저 사라지면 파일을 다시 찾아 지울 수 없다
    // ─────────────────────────────────────────────
    for (const [bucket, folder] of [['business_docs', `${user.id}/biz`], ['business_docs', `${user.id}/certs`], ['visit_photos', user.id]]) {
      const box = adminClient.storage.from(bucket)
      while (true) {
        const { data: files, error: listError } = await box.list(folder, { limit: 100 })
        stopOn(listError)
        if (!files?.length) break
        const { data: removed, error: removeError } = await box.remove(files.map((f) => `${folder}/${f.name}`))
        stopOn(removeError)
        if (!removed?.length) stopOn({ message: '파일이 지워지지 않음' })
      }
    }

    // ─────────────────────────────────────────────
    // Step C: 비즈니스 데이터 정리 (Service Role)
    // ─────────────────────────────────────────────

    // C-1: 직접 등록하고 승인받지 못한 가게는 지운다. 적어 낸 전화번호와 주소가 남지 않아야 한다
    const { data: approved, error: approvedError } = await adminClient
      .from('owner_verifications').select('restaurant_id').eq('owner_id', user.id).eq('status', 'approved')
    stopOn(approvedError)
    let drafts = adminClient.from('restaurants').delete().eq('owner_id', user.id).eq('is_verified', false)
    if (approved?.length) drafts = drafts.not('id', 'in', `(${approved.map((v) => v.restaurant_id).join(',')})`)
    const { error: draftError } = await drafts
    stopOn(draftError)

    // 승인받았지만 관리자가 숨긴 가게는 폐업 처리
    const { error: closeError } = await adminClient
      .from('restaurants')
      .update({ is_closed: true })
      .eq('owner_id', user.id)
      .eq('is_verified', false)
    stopOn(closeError)

    // C-2: 모든 가게 소유권 해제 (owner_id → NULL)
    // FK ON DELETE SET NULL이지만 명시적 해제가 안전
    const { error: releaseError } = await adminClient
      .from('restaurants')
      .update({ owner_id: null })
      .eq('owner_id', user.id)
    stopOn(releaseError)

    // C-3: 심사 요청 삭제 (CASCADE 있지만 명시적 삭제)
    await adminClient
      .from('owner_verifications')
      .delete()
      .eq('owner_id', user.id)

    // ─────────────────────────────────────────────
    // Step D: auth.users 삭제 (CASCADE 자동 발동)
    // → profiles, user_health, device_tokens, notifications 자동 삭제
    // ─────────────────────────────────────────────
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(user.id)

    stopOn(deleteError)

    return new Response(
      JSON.stringify({ success: true, message: '회원 탈퇴 완료' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('delete-account Edge Function 에러:', error)
    const errorMessage = error instanceof Error 
      ? error.message 
      : '탈퇴 처리 중 알 수 없는 오류 발생'
    
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})