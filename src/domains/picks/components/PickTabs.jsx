import { NavLink } from 'react-router-dom'
import Icon from '@/shared/ui/Icon'
import './menu.css'
import './menu.desktop.css'
import { tr } from '@/core/i18n'

/** 식당 고르기(/today)와 메뉴 고르기(/menu)를 오가는 줄. 뒤로가기가 쌓이지 않게 자리를 바꾼다 */
export default function PickTabs() {
  return (
    <nav className="pk-tabs" aria-label={tr('무엇을 고를까요?')}>
      <NavLink to="/today" replace><Icon name="store" size={18} />{tr('식당 고르기')}</NavLink>
      <NavLink to="/menu" replace><Icon name="utensils" size={18} />{tr('메뉴 고르기')}</NavLink>
    </nav>
  )
}
