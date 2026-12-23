// src/main.jsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import { initSentry } from '@/core/lib/sentry'
import { startHealth } from '@/core/lib/health'
import { reloadOnMissingChunk } from '@/core/lib/chunkReload'
import { reloadOnNewVersion } from '@/core/lib/freshVersion'
import App from './app/App'

// [Phase 5] Sentry 초기화 — React 렌더링 전에 실행
initSentry()
startHealth()
reloadOnMissingChunk()
reloadOnNewVersion()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode><App /></React.StrictMode>
)