// src/domains/auth/pages/Login.jsx

import { useState, useEffect } from 'react'
import MobileFrame from '@/shared/ui/MobileFrame'
import { useToast } from '@/shared/ui/ToastProvider'
import { AuthApi } from '../api/auth.api'
import { SERVICE_TERMS_DOC, PRIVACY_DOC } from '@/shared/legal/termsContent'
import LegalModal from '@/shared/ui/LegalModal'
import './Login.css'

export default function Login() {
  const toast = useToast()
  const [pending, setPending] = useState(false)
  const [openDoc, setOpenDoc] = useState(null)
  /**
     * [v3.2] 탈퇴 완료 플래그 확인
     * performFullCleanup에서 localStorage가 삭제되므로
     * sessionStorage에 저장된 플래그를 여기서 소비
     */
  useEffect(() => {
    if (sessionStorage.getItem('withdraw_complete')) {
      sessionStorage.removeItem('withdraw_complete')
      toast.success('회원탈퇴가 완료되었습니다. 그동안 이용해 주셔서 감사합니다.')
    }
  }, [toast])

  const handleOAuth = async (provider) => {
    if (pending) return
    setPending(true)
    try {
      await AuthApi.signInWithOAuth(provider)
    } catch (e) {
      toast.error(e.message || '로그인 중 문제가 발생했습니다.')
      setPending(false)
    }
  }

  return (
    <MobileFrame as="main">
      <div className="login">
        <div className="login-hero">
          <div className="login-bowl" aria-hidden>
            <span className="steam s1" />
            <span className="steam s2" />
            <span className="steam s3" />
            🍲
          </div>
          <h1 className="login-title">
            짜지 않아서
            <br />
            <em>더 맛있는</em> 한 끼
          </h1>
          <p className="login-sub">
            혈압·당뇨·신장 건강이 걱정되시나요?
            <br />
            질환에 맞지 않는 음식을 걸러내고, 국가 인증 식당을 보여드려요.
          </p>
        </div>

        <div className="login-actions">
          <button
            className="oauth oauth-kakao reveal"
            style={{ '--d': '80ms' }}
            disabled={pending}
            onClick={() => handleOAuth('kakao')}
          >
            <span className="oauth-ic">💬</span>
            {pending ? '연결 중...' : '카카오로 시작하기'}
          </button>
          <button
            className="oauth oauth-google reveal"
            style={{ '--d': '140ms' }}
            disabled={pending}
            onClick={() => handleOAuth('google')}
          >
            <span className="oauth-ic">🇬</span>
            {pending ? '연결 중...' : '구글로 시작하기'}
          </button>
        </div>

        <p className="login-terms reveal" style={{ '--d': '200ms' }}>
          로그인 시 바른인증식당의{' '}
          <button type="button" className="login-terms-link" onClick={() => setOpenDoc(SERVICE_TERMS_DOC)}>
            이용약관
          </button>{' '}
          및{' '}
          <button type="button" className="login-terms-link" onClick={() => setOpenDoc(PRIVACY_DOC)}>
            개인정보처리방침
          </button>
          에
          <br />
          동의하는 것으로 간주합니다.
        </p>

        {openDoc && <LegalModal doc={openDoc} onClose={() => setOpenDoc(null)} />}

        <div className="login-trust reveal" style={{ '--d': '260ms' }}>
          <span>🩺</span> 공공데이터 기반 영양 정보 · 의료 진단을 대신하지 않습니다
        </div>
      </div>
    </MobileFrame>
  )
}