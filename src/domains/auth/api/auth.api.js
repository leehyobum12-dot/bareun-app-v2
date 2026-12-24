// src/domains/auth/api/auth.api.js

import { supabase } from '@/core/lib/supabase'
import { toAppError } from '@/core/lib/api'
import { OAUTH_REDIRECT_URL } from '@/core/config/env'
import { tr } from '@/core/i18n'

/**
 * [L-6 수정] provider 화이트리스트
 * - 임의 문자열 전달 방지
 * - 카카오 OAuth 지원 (Q3 답변)
 */
export const ALLOWED_PROVIDERS = ['google', 'kakao']

/**
 * 기존 세션에도 같은 허용목록을 적용하기 위한 판정.
 * provider 정보가 없는 세션은 판정 근거가 없어 막지 않는다.
 */
export function isAllowedProvider(provider) {
  if (!provider) return true
  return ALLOWED_PROVIDERS.includes(provider)
}

export const AuthApi = {
  /**
   * OAuth 로그인
   *
   * [수정 이력]
   * - L-1: redirectTo → OAUTH_REDIRECT_URL (Capacitor 대응)
   * - L-4: 원본 AuthError → toAppError 변환 (에러 일관성)
   * - L-6: provider 화이트리스트 검증
   */
  async signInWithOAuth(provider) {
    if (!ALLOWED_PROVIDERS.includes(provider)) {
      throw toAppError(
        new Error(`Unsupported provider: ${provider}`),
        tr('지원하지 않는 로그인 방식입니다.')
      )
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: OAUTH_REDIRECT_URL,
        queryParams: provider === 'google'
          ? { prompt: 'select_account' }
          : undefined,
      },
    })

    if (error) {
      throw toAppError(error, tr('로그인 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.'))
    }
  },
}