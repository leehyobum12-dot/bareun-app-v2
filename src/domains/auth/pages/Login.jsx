// src/domains/auth/pages/Login.jsx

import { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import { useToast } from '@/shared/ui/ToastProvider'
import { AuthApi } from '../api/auth.api'
import { recordReason } from '@/core/lib/usage'
import { MEMBER_FEATURES, rememberFeature } from '../lib/memberFeature'
import { SERVICE_TERMS_DOC, PRIVACY_DOC, PRIVACY_NOTICE } from '@/shared/legal/termsContent'
import { Soban } from '@/shared/ui/Dish'
import Button from '@/shared/ui/Button'
import BrandMark from '@/shared/ui/BrandMark'
import LanguageButton from '@/shared/ui/LanguageButton'
import LegalModal from '@/shared/ui/LegalModal'
import './Login.css'
import { tr, trLegal } from '@/core/i18n'

// 카카오·구글 로그인 버튼에 쓰도록 각 회사가 정한 표시 (로그인 버튼 디자인 가이드)
const KAKAO_MARK = (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3.5C6.5 3.5 2 7 2 11.3c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.3.3.6.6.4l4.3-2.9c.5.1.9.1 1.4.1 5.5 0 10-3.5 10-7.8S17.5 3.5 12 3.5z" /></svg>
)
const GOOGLE_MARK = (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
)

export default function Login() {
  const toast = useToast()
  const navigate = useNavigate()
  // 가입이 필요한 기능을 누르고 왔으면 왜 필요한지 먼저 알려 준다
  const { feature, storeId } = useLocation().state ?? {}
  const { title, sub } = MEMBER_FEATURES[feature] ?? {
    title: ['어디서 드시든,', '안심되는 밥상'],
    sub: '정부·지자체가 지정한 식당을 모았어요. 지도에서 보고 메뉴와 위치를 확인하세요.',
  }
  useEffect(() => { recordReason('login', feature) }, [feature])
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
      toast.success(tr('회원탈퇴가 완료되었습니다. 그동안 이용해 주셔서 감사합니다.'))
    }
  }, [toast])

  const handleOAuth = async (provider) => {
    if (pending) return
    setPending(true)
    rememberFeature(feature, storeId)
    try {
      await AuthApi.signInWithOAuth(provider)
    } catch (e) {
      toast.error(e.message || tr('로그인 중 문제가 발생했습니다.'))
      setPending(false)
    }
  }

  return (
    <MobileFrame as="main" wide>
      <div className="login">
        <div className="login-hero">
          <LanguageButton className="login-lang" />
          <p className="login-brand"><BrandMark size={34} />{tr('바른인증식당')}</p>
          <Soban kind="soup" className="login-soban" />
        </div>

        <div className="login-panel">
          <h1 className="login-title">{tr(title[0])}<br />{tr(title[1])}</h1>
          <p className="login-sub">{tr(sub)}</p>

          <div className="login-actions">
            <button
              className="oauth oauth-kakao reveal"
              style={{ '--d': '80ms' }}
              disabled={pending}
              onClick={() => handleOAuth('kakao')}
            >
              <span className="oauth-ic">{KAKAO_MARK}</span>
              {pending ? tr('연결 중...') : tr('카카오로 시작하기')}
            </button>
            <button
              className="oauth oauth-google reveal"
              style={{ '--d': '140ms' }}
              disabled={pending}
              onClick={() => handleOAuth('google')}
            >
              <span className="oauth-ic">{GOOGLE_MARK}</span>
              {pending ? tr('연결 중...') : tr('구글로 시작하기')}
            </button>
            <Button variant="soft" size="lg" className="login-browse reveal" style={{ '--d': '200ms' }}
              onClick={() => navigate('/', { replace: true })}>
              {tr('로그인 없이 식당 둘러보기')}
            </Button>
          </div>

          <p className="login-terms reveal" style={{ '--d': '200ms' }}>
            {tr('처음 가입하시면 다음 화면에서 동의를 받아요.')}
            <br />
            <button type="button" className="login-terms-link" onClick={() => setOpenDoc(SERVICE_TERMS_DOC)}>{tr('이용약관')}</button>
            {' · '}
            <button type="button" className="login-terms-link" onClick={() => setOpenDoc(PRIVACY_DOC)}>{tr('개인정보처리방침')}</button>
          </p>

          {PRIVACY_NOTICE && <p className="policy-notice">{trLegal(PRIVACY_NOTICE)}</p>}

          {openDoc && <LegalModal doc={openDoc} onClose={() => setOpenDoc(null)} />}

          <div className="login-trust reveal" style={{ '--d': '260ms' }}>
            {tr('공공데이터 기반 영양 정보이며 의료 진단을 대신하지 않습니다')}
          </div>
        </div>
      </div>
    </MobileFrame>
  )
}
