// src/domains/onboarding/lib/resume.js
//
// 온보딩 이어하기 판정.
// 약관 동의 상태는 profiles.terms_agreed에 저장되므로, 동의 후 이탈한
// 사용자는 약관 화면을 다시 거치지 않고 건강정보 입력부터 이어간다.
// 건강정보를 받지 않는 동안에는 약관 동의가 가입의 마지막 단계다.

import { HEALTH_INPUT_ENABLED } from '@/core/config/env'

export function getOnboardingResumePath(user) {
  if (!user) return '/login'
  if (user.onboardingCompleted) return '/'
  if (HEALTH_INPUT_ENABLED && user.termsAgreed) return '/health/step1'
  return '/onboarding/terms'
}
