import { useNavigate } from 'react-router-dom'
import Icon from '@/shared/ui/Icon'
import MobileFrame from '@/shared/ui/MobileFrame'
import { tr } from '@/core/i18n'
import '@/domains/account/pages/account.css' // 묶음 제목과 수 표시
import './friends.css'

/** 친구, 초대, 채팅 화면의 공통 틀. foot은 화면 아래에 붙는 칸, back은 돌아갈 화면이 없을 때 가는 곳 */
export default function FriendsFrame({ title, action, foot, back = '/mypage', children }) {
  const navigate = useNavigate()
  return (
    <MobileFrame as="main" wide>
      <div className="fr">
        <header className="fr-top">
          <div className="fr-in">
            <button type="button" className="ow-back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(back, { replace: true }))} aria-label={tr('뒤로')}><Icon name="arrow-left" size={24} /></button>
            <h1>{title}</h1>
            {action}
          </div>
        </header>
        <div className="fr-in fr-body">{children}</div>
        {foot && <div className="fr-foot"><div className="fr-in">{foot}</div></div>}
      </div>
    </MobileFrame>
  )
}

const COLORS = 4
/** 별명의 첫 글자. 색은 별명마다 늘 같다 */
export function Avatar({ name, big }) {
  const color = [...name].reduce((sum, c) => sum + c.codePointAt(0), 0) % COLORS
  return <span className={`fr-avatar fr-avatar--${color} ${big ? 'big' : ''}`} aria-hidden="true">{[...name][0]}</span>
}
