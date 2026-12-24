// 동네 손맛 화면의 공통 틀. 인증 식당(주황)과 헷갈리지 않게 파란색을 쓴다
import { useNavigate } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import Icon from '@/shared/ui/Icon'
import './local.css'
import { tr } from '@/core/i18n'

export default function LocalFrame({ title, back, wide, children }) {
  const navigate = useNavigate()
  return (
    <MobileFrame as="main" wide>
      <div className="lc">
        <header className="lc-top">
          <div className={wide ? 'lc-in lc-in--wide' : 'lc-in'}>
            <button className="ow-back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(back, { replace: true }))} aria-label={tr('뒤로')}><Icon name="arrow-left" size={24} /></button>
            <h1>{title}</h1>
          </div>
        </header>
        {children}
      </div>
    </MobileFrame>
  )
}
