// 가게 상세: 대표 메뉴판. 메뉴를 모르는 가게에서는 아는 손님에게 묻는다
import { useState } from 'react'
import { useAuth } from '@/domains/auth'
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import { menuKind } from '@/shared/utils/dish'
import { menuList } from '@/shared/utils/menu'
import { dayText } from '@/shared/utils/day'
import { isTranslated, locale, menuName, tr } from '@/core/i18n'
import { menuPrices } from '../lib/facts'
import MenuTipSheet from './MenuTipSheet'
import './menuTips.css'

export default function MenuBoard({ store, facts, onJoin }) {
  const { user } = useAuth()
  const [telling, setTelling] = useState(false)
  // 서버가 받을 준비가 되었고, 사장님이 내려 달라고 하지 않은 식당에서만 묻는다
  const open = Boolean(facts && 'tips' in facts)
  const menus = menuPrices(menuList(store.main_menu), facts?.prices, facts?.tips)
  const month = facts?.price_date && menus.some(({ price, people }) => price && !people) && dayText(facts.price_date, { year: 'numeric', month: 'long' })
  const waiting = menus.some(({ people }) => people === 1)
  const agreed = menus.some(({ people }) => people > 1)
  const tell = () => (user ? setTelling(true) : onJoin('tip'))
  const sheet = telling && <MenuTipSheet store={store} menus={menus} mine={facts.my_tips} onClose={() => setTelling(false)} />
  if (!menus.length) {
    return open && (
      <>
        <button type="button" className="mt-ask" onClick={tell}>
          <Icon name="utensils" size={22} />
          <span><strong>{tr('이 식당의 메뉴를 아시나요?')}</strong><small>{tr('다른 손님이 고를 때 도움이 돼요.')}</small></span>
          <Icon name="chevron-right" size={18} />
        </button>
        {sheet}
      </>
    )
  }
  return (
    <section className="rd-menu" aria-labelledby="rd-menu-title">
      <h3 id="rd-menu-title">{tr('대표 메뉴')} {menus.length > 1 && <span>{menus.length}</span>}</h3>
      <ul>
        {menus.map(({ name: menu, price, people }) => (
          <li key={menu}>
            {/* 맞는 그림이 없는 메뉴에 다른 음식을 그려 넣지 않는다 */}
            <span className="rd-menu-dish">{menuKind(menu) ? <Dish kind={menuKind(menu)} /> : <Icon name="utensils" size={20} />}</span>
            <span className="rd-menu-name">
              {menuName(menu)}
              {/* 가게에서 그대로 보여 주고 주문할 수 있게 한국어 이름도 적는다 */}
              {isTranslated() && <span className="name-ko" lang="ko">{menu}</span>}
              {price && <strong className="rd-menu-price">{tr('{price}원', { price: price.toLocaleString(locale()) })}{people === 1 && <small className="mt-wait">{tr('확인 전')}</small>}</strong>}
            </span>
          </li>
        ))}
      </ul>
      {agreed && <p>{tr('손님들이 알려 준 가격이 들어 있어요.')}</p>}
      {waiting && <p>{tr("'확인 전'은 손님 한 분이 알려 준 가격이에요. 다른 손님도 같은 가격을 알려 주면 표시가 사라져요.")}</p>}
      <p>{month && <>{tr('가격은 {month} 착한가격업소 자료예요.', { month })} </>}{tr('메뉴와 가격은 바뀔 수 있으니 가게에 확인해 주세요.')}</p>
      {open && <button type="button" className="mt-open" onClick={tell}><Icon name="tag" size={18} />{tr('메뉴와 가격 알려 주기')}</button>}
      {sheet}
    </section>
  )
}
