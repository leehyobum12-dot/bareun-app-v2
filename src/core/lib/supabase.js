// src/core/lib/supabase.js

import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/core/config/env'
import { reportServerError } from './health'

/*
 * 인터넷이 끊긴 것이 확실하면 바로 실패시킨다.
 * 라이브러리는 네트워크 오류를 7초 넘게 여러 번 재시도하는데, 그동안 화면은 불러오는 중에 머문다.
 * AbortError는 재시도하지 않는 오류로 약속되어 있다.
 */
const connectionLost = () => new DOMException('Failed to fetch', 'AbortError')

/*
 * 서버가 연결만 받고 답하지 않으면 브라우저는 몇 분이고 기다린다. 이 시간 안에 답이 시작되지 않으면 끊고 '다시 시도'를 보여 준다.
 * - DB: 차례를 최대 10초 기다리고 회원의 요청을 8초까지 처리하므로 그보다 길게 둔다
 * - 로그인: 라이브러리가 30초 안에서 스스로 다시 시도하므로, 두 번 물을 수 있는 시간으로 둔다
 * - 함수: AI 답변은 두 번 묻는 시간보다 길게 둔다
 * 사진과 서류(/storage/)는 느린 인터넷에서 오래 걸릴 수 있어 끊지 않는다.
 */
const TIME_LIMITS = [['/rest/v1/', 20_000], ['/auth/v1/', 15_000], ['/functions/v1/', 60_000]]
const BODY_LIMIT = 60_000 // 답이 오기 시작했으면 느린 인터넷에서도 다 받을 수 있게 넉넉히 기다린다

async function limitedFetch(input, init) {
  const url = String(input?.url ?? input)
  const limit = TIME_LIMITS.find(([path]) => url.startsWith(SUPABASE_URL + path))?.[1]
  if (!limit) return fetch(input, init)
  const controller = new AbortController()
  const given = init?.signal
  if (given?.aborted) controller.abort(given.reason)
  given?.addEventListener('abort', () => controller.abort(given.reason), { once: true })
  const giveUp = () => controller.abort(connectionLost())
  const timer = setTimeout(giveUp, limit)
  try {
    const res = await fetch(input, { ...init, signal: controller.signal })
    setTimeout(giveUp, BODY_LIMIT) // 다 받은 뒤에 끊는 것은 아무 일도 하지 않는다
    return res
  } finally {
    clearTimeout(timer)
  }
}

const offlineAwareFetch = (input, init) =>
  navigator.onLine === false
    ? Promise.reject(connectionLost())
    : limitedFetch(input, init).then((res) => {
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