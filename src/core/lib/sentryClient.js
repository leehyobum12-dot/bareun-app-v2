// src/core/lib/sentryClient.js — Sentry 본체. sentry.js가 첫 화면을 그린 뒤에 불러온다.

import * as Sentry from '@sentry/react'

export function start(dsn) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({
        maskAllText: true,       // 모든 텍스트 마스킹 (개인정보 보호)
        blockAllMedia: true,     // 미디어 차단
      }),
    ],
    // 성능 추적: 프로덕션 20%, 개발 100%
    tracesSampleRate: import.meta.env.PROD ? 0.2 : 1.0,
    // 세션 녹화: 평상시 10%, 에러 시 100%
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
  })
}

export const { captureException } = Sentry
