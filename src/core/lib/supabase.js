// src/core/lib/supabase.js

import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/core/config/env'
import { reportServerError } from './health'

/*
 * 인터넷이 끊긴 것이 확실하면 바로 실패시킨다.
 * 라이브러리는 네트워크 오류를 7초 넘게 여러 번 재시도하는데, 그동안 화면은 불러오는 중에 머문다.
 * AbortError는 재시도하지 않는 오류로 약속되어 있다.
 */
const offlineAwareFetch = (input, init) =>
  navigator.onLine === false
    ? Promise.reject(new DOMException('Failed to fetch', 'AbortError'))
    : fetch(input, init).then((res) => {
        if (res.status >= 500) reportServerError(input, init?.method, res.status)
        return res
      })

/**
 * [L-2 수정] PKCE 플로우 활성화
 *
 * 근거: OAuth 2.1 RFC Draft — PKCE is mandatory for public clients
 * - implicit: access token이 URL fragment에 노출 (브라우저 히스토리, 로그)
 * - pkce: code_verifier/code_challenge로 토큰 교환, 노출 없음
 *
 * detectSessionInUrl: OAuth 콜백 시 URL의 code 파라미터로 세션 자동 감지
 */
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: true,
  },
  global: { fetch: offlineAwareFetch },
})