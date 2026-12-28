// src/shared/ui/ErrorBoundary.jsx

import { Component } from 'react'
import { isReloading } from '@/core/lib/chunkReload'
import { reportCrash } from '@/core/lib/health'
import { rich, tr } from '@/core/i18n'
import { Soban } from './Dish'

/** 오류 안내 화면. 라우터의 errorElement에서도 같은 화면을 쓴다. */
export function ErrorFallback() {
  if (isReloading()) {
    return (
      <div className="frame" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="spinner" role="status" aria-label={tr('불러오는 중이에요.')} />
      </div>
    )
  }
  return (
    <div className="frame" style={{ display: 'grid', placeItems: 'center', textAlign: 'center', padding: 32 }}>
      <div>
        <Soban className="empty-soban" />
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-xl)', marginBottom: 10 }}>
          {rich('화면을 불러오는 중<br>문제가 생겼어요')}
        </h1>
        <p style={{ color: 'var(--ink-500)', fontSize: 'var(--text-sm)', marginBottom: 28 }}>
          {rich('일시적인 오류일 수 있습니다.<br>아래 버튼을 눌러 다시 시도해 주세요.')}
        </p>
        <button className="btn btn-primary btn-lg" onClick={() => window.location.reload()}>
          {tr('새로고침 하기')}
        </button>
      </div>
    </div>
  )
}

export default class ErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info.componentStack)
    reportCrash(error, {
      extra: { componentStack: info.componentStack },
    })
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return <ErrorFallback />
  }
}
