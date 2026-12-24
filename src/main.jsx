// src/main.jsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import { initSentry } from '@/core/lib/sentry'
import { startHealth } from '@/core/lib/health'
import { reloadOnMissingChunk } from '@/core/lib/chunkReload'
import { reloadOnNewVersion } from '@/core/lib/freshVersion'
import { loadFont } from '@/core/lib/font'
import { startLanguage } from '@/core/i18n'
import App from './app/App'

loadFont()
// [Phase 5] Sentry 초기화 — React 렌더링 전에 실행
initSentry()
startHealth()
reloadOnMissingChunk()
reloadOnNewVersion()

// 영어를 골라 둔 손님만 영어 자료를 기다린다. 한국어는 바로 그린다
startLanguage().then(() => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode><App /></React.StrictMode>
  )
})