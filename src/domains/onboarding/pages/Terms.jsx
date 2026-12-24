import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { OnboardingApi } from '../api/onboarding.api'
import { HEALTH_INPUT_ENABLED } from '@/core/config/env'
import { SERVICE_TERMS_DOC, LOCATION_TERMS_DOC, MEMBER_CONSENT_DOC } from '@/shared/legal/termsContent'
import LanguageButton from '@/shared/ui/LanguageButton'
import LegalModal from '@/shared/ui/LegalModal'
import './onboarding.css'
import { rich, tr } from '@/core/i18n'

// 필수 동의 문구는 외부 링크(Notion)에 의존하지 않고 앱 내 모달로 전문을 보여준다
// 건강 정보는 넣지 않아도 가입할 수 있으므로, 그 동의와 건강 필터 안내는 건강 정보를 넣는 화면(HealthStep1)에서 따로 받는다
const CONSENTS = [
  { key: 'age', label: '만 14세 이상입니다' },
  { key: 'terms', label: '서비스 이용약관 동의', doc: SERVICE_TERMS_DOC },
  { key: 'location', label: '위치기반서비스 이용약관 동의', doc: LOCATION_TERMS_DOC },
  { key: 'privacy', label: '개인정보 수집·이용 동의', doc: MEMBER_CONSENT_DOC },
]

const checkAll = (value) => Object.fromEntries(CONSENTS.map((c) => [c.key, value]))

export default function Terms() {
  const { user, refresh, logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [agreed, setAgreed] = useState(() => checkAll(false))
  const [busy, setBusy] = useState(false)
  const [openDoc, setOpenDoc] = useState(null)
  const allAgreed = Object.values(agreed).every(Boolean)

  const toggle = (key) => setAgreed((p) => ({ ...p, [key]: !p[key] }))
  const toggleAll = () => { const v = !allAgreed; setAgreed(checkAll(v)) }

  const handleAgree = async () => {
    setBusy(true)
    try {
      await OnboardingApi.saveTermsAgreement(user.id)
      // refresh가 실패하면 이동하지 않는다 (동의는 저장돼 있어 재시도 가능)
      if (!(await refresh())) return
      toast.success(tr('동의가 완료되었습니다.'))
      navigate(HEALTH_INPUT_ENABLED ? '/health/step1' : '/', { replace: true })
    } catch (e) { toast.error(e.message) }
    finally { setBusy(false) }
  }

  // 보는 것은 누구나 할 수 있으므로, 동의하지 않으면 로그아웃하고 식당을 보게 한다
  const browse = async () => {
    setBusy(true)
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <MobileFrame as="main">
      <div className="ob-page">
        <LanguageButton className="ob-lang" />
        <p className="ob-eyebrow reveal">{tr('바른인증식당')}</p>
        <h1 className="ob-title reveal">{rich('서비스 이용을 위해<br>약관에 동의해 주세요')}</h1>

        <div className="ob-disclaimer reveal" style={{ '--d': '60ms' }}>
          <strong>{tr('식당 정보 안내')}</strong>
          <p>{rich('본 서비스의 나트륨·식재료 정보는 <b>공공데이터 추정치</b>이며 실제 조리법에 따라 오차가 있을 수 있습니다. 중증 질환이나 치명적 알레르기가 있으신 경우 취식 전 반드시 식당에 직접 확인해 주세요.')}</p>
        </div>

        <div className="card reveal" style={{ '--d': '100ms', padding: 20 }}>
          <label className="consent-all">
            <input type="checkbox" checked={allAgreed} onChange={toggleAll} />
            <span>{rich('필수 항목에 <b>모두 동의</b>합니다')}</span>
          </label>
          <div className="consent-list">
            {CONSENTS.map((c) => (
              <div key={c.key} className="consent-row">
                <label className="consent-check">
                  <input type="checkbox" checked={agreed[c.key]} onChange={() => toggle(c.key)} />
                  <span>{tr('[필수] {label}', { label: tr(c.label) })}</span>
                </label>
                {c.doc && (
                  <button type="button" className="consent-link" aria-label={tr('{label} 내용 보기', { label: tr(c.label) })} onClick={() => setOpenDoc(c.doc)}>{tr('보기')}</button>
                )}
              </div>
            ))}
          </div>
        </div>

        <Button size="lg" block disabled={!allAgreed || busy} onClick={handleAgree}
          className="reveal" style={{ '--d': '140ms', marginTop: 24 }}>
          {busy ? tr('저장 중…') : tr('동의하고 계속하기')}
        </Button>

        <Button variant="soft" block disabled={busy} onClick={browse} style={{ marginTop: 12 }}>
          {tr('가입하지 않고 식당 둘러보기')}
        </Button>

        {openDoc && <LegalModal doc={openDoc} onClose={() => setOpenDoc(null)} />}
      </div>
    </MobileFrame>
  )
}