import { lazy, Suspense, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth, rememberFeature } from '@/domains/auth'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import LegalModal from '@/shared/ui/LegalModal'
import { BUSINESS_INFO, BUSINESS_READY } from '@/shared/legal/businessInfo'
import { PRIVACY_DOC, SERVICE_TERMS_DOC } from '@/shared/legal/termsContent'
import { PLANS, REFUND_DAYS } from '../../../../supabase/functions/pass-pay/plans.js'
import { CAN_SELL } from '../config'
import { day, won } from '../lib/format'
import { activeUntil, usePassOrders } from '../lib/usePass'
import './pass.css'

const Checkout = lazy(() => import('../components/Checkout'))

const monthly = PLANS.month.amount / PLANS.month.days
const saving = Math.floor((1 - PLANS.year.amount / PLANS.year.days / monthly) * 100)

const NOTES = [
  '한 번만 결제돼요. 기간이 끝나도 자동으로 다시 결제되지 않아요.',
  `결제하고 ${REFUND_DAYS}일 안에는 마이페이지에서 바로 전액 환불받을 수 있어요.`,
  `${REFUND_DAYS}일이 지나도 쓴 날수만큼만 빼고 마이페이지에서 환불받을 수 있어요.`,
  '이용 중에 또 사면 끝나는 날 뒤로 기간이 이어져요.',
  '식당 추천과 순서는 이용권과 관계없이 모두에게 똑같아요.',
]

export default function Pass() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [plan, setPlan] = useState('year')
  const [doc, setDoc] = useState(null)
  const { data: orders } = usePassOrders()
  const until = activeUntil(orders)
  // 결제창에서 실패해 돌아온 경우. 주소에 적힌 문구는 누구나 바꿀 수 있어 그대로 보여 주지 않는다
  const failed = params.get('code')

  return (
    <MobileFrame as="main">
      <div className="ps">
        <div className="ps-topbar">
          <button className="ow-back" onClick={() => navigate(user ? '/mypage' : '/')} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>
          <h1>광고 없이 보기</h1>
        </div>

        {failed && (
          <p className="ps-alert" role="alert">
            {failed === 'PAY_PROCESS_CANCELED' ? '결제를 취소했어요. ' : '결제가 끝나지 않았어요. '}
            돈은 빠져나가지 않았어요.
          </p>
        )}

        <header className="ps-hero">
          <h2>광고 없이,<br />식당만 편하게 보세요</h2>
          <p>식당 목록과 가게 상세에 나오는 광고 상품이 사라져요. 로그인한 모든 기기에서 똑같이 적용돼요.</p>
          {until && <p className="ps-now"><Icon name="check" size={18} />{day(until)}까지 이용 중이에요</p>}
        </header>

        <fieldset className="ps-plans">
          <legend>이용권 고르기</legend>
          {Object.entries(PLANS).map(([key, p]) => (
            <label key={key} className={`ps-plan ${plan === key ? 'on' : ''}`}>
              <input type="radio" name="plan" value={key} checked={plan === key} onChange={() => setPlan(key)} />
              <span className="ps-plan-name">
                <strong>{p.name}</strong>
                <small>{key === 'year' ? `30일 이용권보다 하루 값이 ${saving}% 싸요` : '짧게 써 보고 싶을 때'}</small>
              </span>
              <b>{won(p.amount)}</b>
            </label>
          ))}
          <p className="ps-vat">부가세가 포함된 가격이에요.</p>
        </fieldset>

        <ul className="ps-notes">
          {NOTES.map((n) => <li key={n}><Icon name="check" size={18} />{n}</li>)}
        </ul>

        {!CAN_SELL ? (
          <p className="ps-alert">지금은 이용권을 팔지 않아요. 이미 산 이용권은 그대로 쓸 수 있어요.</p>
        ) : !user ? (
          <Button size="lg" block onClick={() => navigate('/login', { state: { feature: 'pass' } })}>로그인하고 결제하기</Button>
        ) : !user.onboardingCompleted ? (
          <Button size="lg" block onClick={() => { rememberFeature('pass'); navigate('/') }}>가입 마치고 결제하기</Button>
        ) : (
          <Suspense fallback={<div className="ps-wait"><div className="spinner" /></div>}>
            <Checkout plan={plan} amount={PLANS[plan].amount} />
          </Suspense>
        )}

        <footer className="ps-footer">
          <p>
            <button type="button" onClick={() => setDoc(SERVICE_TERMS_DOC)}>이용약관과 환불 규정</button>
            <button type="button" onClick={() => setDoc(PRIVACY_DOC)}>개인정보처리방침</button>
          </p>
          {BUSINESS_READY && (
            <address>
              {BUSINESS_INFO.name} · 대표 {BUSINESS_INFO.owner}<br />
              {BUSINESS_INFO.address}<br />
              전화 {BUSINESS_INFO.phone} · {BUSINESS_INFO.email}<br />
              사업자등록번호 {BUSINESS_INFO.bizNumber}<br />
              통신판매업 {BUSINESS_INFO.mailOrderNumber}
            </address>
          )}
        </footer>
        {doc && <LegalModal doc={doc} onClose={() => setDoc(null)} />}
      </div>
    </MobileFrame>
  )
}
