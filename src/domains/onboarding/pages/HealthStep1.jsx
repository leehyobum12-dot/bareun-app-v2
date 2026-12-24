import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import { useAuth, rememberFeature, rememberedFeature } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { DISEASE_CATEGORIES, DISEASES_WITH_STAGES } from '../constants'
import { OnboardingApi } from '../api/onboarding.api'
import { HEALTH_CONSENT_DOC } from '@/shared/legal/termsContent'
import { DISCLAIMER_CLAUSES, DISCLAIMER_TITLE } from '../lib/disclaimerContent'
import LegalModal from '@/shared/ui/LegalModal'
import { getDiseaseDraft, setDiseaseDraft, clearDiseaseDraft } from '../lib/draft'
import Icon from '@/shared/ui/Icon'
import './onboarding.css'
import { rich, tr } from '@/core/i18n'

export default function HealthStep1() {
  const { user, refresh } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [selected, setSelected] = useState(
    () => getDiseaseDraft(user.id) ?? user?.healthProfile?.diseases ?? []
  )
  // 저장한 건강 정보가 있거나 2단계에서 돌아왔으면 이미 동의한 사람이다
  const [agreed, setAgreed] = useState(
    () => Boolean(getDiseaseDraft(user.id) || user?.healthProfile?.diseases?.length)
  )
  const [busy, setBusy] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  // 온보딩을 마친 사용자 = 마이페이지에서 들어온 수정 화면.
  // 이때 질환을 모두 해제하고 누르면 건너뛰기가 아니라 "모두 지우고 저장"이라 글자를 "저장"으로 보여 줌
  const isEditing = !!user?.onboardingCompleted

  // 건강 정보를 넣으려고 가입한 사람은 여기서 볼일이 끝난다. 저장한 뒤 이 화면으로 다시 보내지 않는다
  useEffect(() => { if (rememberedFeature() === 'health') rememberFeature(null) }, [])

  const toggle = (d) => setSelected((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d]))

  const handleNext = async () => {
    setBusy(true)
    try {
      if (selected.length === 0) {
        await OnboardingApi.saveHealthProfile(user.id, { diseases: [], stages: {} })
        clearDiseaseDraft()
        if (await refresh()) navigate('/')
        return
      }
      if (selected.some((d) => DISEASES_WITH_STAGES.includes(d))) {
        setDiseaseDraft(user.id, selected)
        navigate('/health/step2', { state: { diseases: selected } })
      } else {
        await OnboardingApi.saveHealthProfile(user.id, { diseases: selected, stages: {} })
        clearDiseaseDraft()
        if (await refresh()) {
          toast.success(tr('건강 프로필이 저장되었습니다.'))
          navigate('/')
        }
      }
    } catch (e) { toast.error(e.message) }
    finally { setBusy(false) }
  }

  return (
    <MobileFrame as="main">
      <div className="ob-page">
        {isEditing && (
          <button type="button" className="ow-back ob-back" onClick={() => { clearDiseaseDraft(); navigate('/mypage') }} aria-label={tr('뒤로')}>
            <Icon name="arrow-left" size={24} />
          </button>
        )}
        <div className="ob-progress reveal">
          <div className="ob-progress-track"><i style={{ width: '50%' }} /></div>
          <span>1 / 2</span>
        </div>
        <h1 className="ob-title reveal">{rich('건강 상태를<br>알려주세요')}</h1>
        <p className="ob-sub reveal" style={{ '--d': '40ms' }}>{rich('해당하는 질환을 모두 선택해 주세요.<br>식당을 걸러드릴 때 사용합니다.')}</p>

        {DISEASE_CATEGORIES.map((cat, ci) => (
          <section key={cat.id} className="reveal" style={{ '--d': `${80 + ci * 60}ms`, marginBottom: 24 }}>
            <h2 className="ob-cat-name">
              <span className="ob-cat-ic" style={{ background: cat.bg, color: cat.color }}>{cat.icon}</span>
              {tr(cat.name)}
            </h2>
            <div className="ob-disease-grid">
              {cat.diseases.map((d) => {
                const on = selected.includes(d)
                return (
                  <button key={d} type="button" className={`ob-disease ${on ? 'on' : ''}`}
                    style={on ? { borderColor: cat.color, background: cat.bg, color: cat.color } : undefined}
                    aria-pressed={on} onClick={() => toggle(d)}>
                    {on && <Icon name="check" size={18} strokeWidth={3} className="ob-disease-check" />}{tr(d)}
                  </button>
                )
              })}
            </div>
          </section>
        ))}

        {selected.length > 0 && (
          <section className="card ob-consent" aria-labelledby="health-consent-title">
            <h2 id="health-consent-title">{tr(HEALTH_CONSENT_DOC.title)}</h2>
            <dl>
              {HEALTH_CONSENT_DOC.rows.map(([name, text]) => <div key={name}><dt>{tr(name)}</dt><dd>{tr(text)}</dd></div>)}
            </dl>
            <label className="consent-check">
              <input type="checkbox" checked={agreed} onChange={() => setAgreed((v) => !v)} />
              <span>{tr('건강 정보를 모으고 쓰는 데 동의하고, 이용 안내를 확인했습니다')}</span>
            </label>
            <button type="button" className="consent-link" onClick={() => setGuideOpen(true)}>{tr('{title} 보기', { title: tr(DISCLAIMER_TITLE) })}</button>
          </section>
        )}

        <Button size="lg" block disabled={busy || (selected.length > 0 && !agreed)} onClick={handleNext} style={{ marginTop: 8 }}>
          {busy ? tr('저장 중…') : selected.length ? tr('다음 단계') : isEditing ? tr('저장') : tr('건너뛰기')}
        </Button>
      </div>
      {guideOpen && <LegalModal doc={{ title: DISCLAIMER_TITLE, sections: [{ list: DISCLAIMER_CLAUSES }] }} onClose={() => setGuideOpen(false)} />}
    </MobileFrame>
  )
}