// src/domains/onboarding/pages/HealthStep2.jsx

import { useState } from 'react'
import { useLocation, useNavigate, Navigate } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { STAGE_QUESTIONS } from '../constants'
import { OnboardingApi } from '../api/onboarding.api'
import { clearDiseaseDraft } from '../lib/draft'
import Icon from '@/shared/ui/Icon'
import { allowedStagesFor, UNKNOWN_STAGE } from '../lib/healthProfile'
import './onboarding.css'
import { rich, tr } from '@/core/i18n'

export default function HealthStep2() {
  const { user, refresh } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const diseases = location.state?.diseases ?? user?.healthProfile?.diseases ?? []
  const targets = diseases.filter((d) => STAGE_QUESTIONS[d])
  // 기존 저장값 중 허용목록에 있는 단계만 초기값으로 쓴다
  const [stages, setStages] = useState(() =>
    Object.fromEntries(
      Object.entries(user?.healthProfile?.stages ?? {}).filter(
        ([d, v]) => allowedStagesFor(d).includes(v)
      )
    )
  )
  const [busy, setBusy] = useState(false)                                 // hook

  /*
   * [C-4 수정] step1을 거치지 않은 직접 접근 방어
   *
   * 조건 1: diseases가 빈 배열 → step1 미경유
   * 조건 2: targets가 빈 배열 → 단계 질문이 없는 질환만 있음
   *          (이 경우 step1에서 바로 저장되어야 정상)
   *
   * 두 경우 모두 /health/step1으로 리디렉트
   */
  if (diseases.length === 0 || targets.length === 0) {
    return <Navigate to="/health/step1" replace />
  }

  const select = (d, v) => setStages((p) => ({ ...p, [d]: v }))

  // 단계 질문이 있는 질환은 단계 선택 전까지 완료할 수 없다
  const allStagesSelected = targets.every((d) => stages[d])

  const handleComplete = async () => {
    setBusy(true)
    try {
      await OnboardingApi.saveHealthProfile(user.id, { diseases, stages })
      clearDiseaseDraft()
      if (!(await refresh())) return
      toast.success(tr('건강 프로필이 완성되었습니다.'))
      navigate('/', { replace: true })
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <MobileFrame as="main">
      <div className="ob-page">
        <button type="button" className="ow-back ob-back" onClick={() => navigate('/health/step1', { replace: true })} aria-label={tr('뒤로')}>
          <Icon name="arrow-left" size={24} />
        </button>
        <div className="ob-progress reveal">
          <div className="ob-progress-track"><i style={{ width: '100%' }} /></div>
          <span>2 / 2</span>
        </div>
        <h1 className="ob-title reveal">{rich('조금 더 자세히<br>알려주세요')}</h1>
        <p className="ob-sub reveal" style={{ '--d': '40ms' }}>{tr('선택하신 질환의 현재 단계를 알려주세요.')}</p>

        {targets.map((d, i) => {
          const q = STAGE_QUESTIONS[d]
          const options = [
            ...q.options,
            { id: UNKNOWN_STAGE, label: '잘 모르겠어요', desc: '추후에 다시 설정할 수 있어요', tone: 'unknown' },
          ]
          return (
            <section className="ob-stage reveal" style={{ '--d': `${80 + i * 60}ms` }} key={d}>
              <h2 className="ob-stage-title">{tr(q.title)}</h2>
              {q.subtitle && <p className="ob-stage-sub">{tr(q.subtitle)}</p>}
              <div className="ob-stage-list">
                {options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`ob-stage-opt ${stages[d] === opt.id ? 'on' : ''}`}
                    aria-pressed={stages[d] === opt.id}
                    onClick={() => select(d, opt.id)}
                  >
                    <span className={`ob-stage-ic ob-stage-ic--${opt.tone}`} aria-hidden="true" />
                    <span>
                      <b>{tr(opt.label)}</b>
                      {opt.desc && <small>{tr(opt.desc)}</small>}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )
        })}

        <Button size="lg" block disabled={busy || !allStagesSelected} onClick={handleComplete}>
          {busy ? tr('저장 중…') : tr('완료하기')}
        </Button>
      </div>
    </MobileFrame>
  )
}
