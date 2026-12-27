import { useNavigate } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import Icon from '@/shared/ui/Icon'
import './picks.css'
import { tr } from '@/core/i18n'

/** 오늘 여기 어때요와 같이 고르기의 공통 틀. foot은 화면 아래에 붙는 단추 칸 */
export default function PickFrame({ title, foot, wide, children }) {
  const navigate = useNavigate()
  return (
    <MobileFrame as="main" wide>
      <div className={wide ? 'pk pk--wide' : 'pk'}>
        <header className="pk-top">
          <div className="pk-in">
            {/* 링크로 바로 들어온 사람은 돌아갈 화면이 없어 홈으로 보낸다 */}
            <button className="ow-back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/', { replace: true }))} aria-label={tr('뒤로')}><Icon name="arrow-left" size={24} /></button>
            <h1>{title}</h1>
          </div>
        </header>
        <div className="pk-in pk-body">{children}</div>
        {foot && <div className="pk-foot"><div className="pk-in">{foot}</div></div>}
      </div>
    </MobileFrame>
  )
}
