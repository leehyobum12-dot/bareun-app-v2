// src/domains/auth/pages/Login.jsx

import { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import { useToast } from '@/shared/ui/ToastProvider'
import { finishIntro } from '@/domains/welcome'
import OAuthButtons from '../components/OAuthButtons'
import { recordReason } from '@/core/lib/usage'
import { MEMBER_FEATURES } from '../lib/memberFeature'
import { SERVICE_TERMS_DOC, PRIVACY_DOC, PRIVACY_NOTICE } from '@/shared/legal/termsContent'
import { Soban } from '@/shared/ui/Dish'
import Button from '@/shared/ui/Button'
import BrandMark from '@/shared/ui/BrandMark'
import LanguageButton from '@/shared/ui/LanguageButton'
import LegalModal from '@/shared/ui/LegalModal'
import './Login.css'
import { tr, trLegal } from '@/core/i18n'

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
            <OAuthButtons feature={feature} storeId={storeId} />
            <Button variant="soft" size="lg" className="login-browse reveal" style={{ '--d': '200ms' }}
              onClick={() => { finishIntro(); navigate('/', { replace: true }) }}>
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
