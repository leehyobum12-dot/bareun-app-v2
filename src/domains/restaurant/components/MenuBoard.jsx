// 가게 상세: 대표 메뉴판. 메뉴를 모르는 가게는 자리를 차지하지 않는다
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import { menuKind } from '@/shared/utils/dish'
import { menuList } from '@/shared/utils/menu'
import { dayText } from '@/shared/utils/day'
import { isTranslated, locale, menuName, tr } from '@/core/i18n'
import { menuPrices } from '../lib/facts'

export default function MenuBoard({ store, facts }) {
  const menus = menuPrices(menuList(store.main_menu), facts?.prices)
  const month = facts?.price_date && menus.some(({ price }) => price) && dayText(facts.price_date, { year: 'numeric', month: 'long' })
  if (!menus.length) return null
  return (
    <section className="rd-menu" aria-labelledby="rd-menu-title">
      <h3 id="rd-menu-title">{tr('대표 메뉴')} {menus.length > 1 && <span>{menus.length}</span>}</h3>
      <ul>
        {menus.map(({ name: menu, price }) => (
          <li key={menu}>
            {/* 맞는 그림이 없는 메뉴에 다른 음식을 그려 넣지 않는다 */}
            <span className="rd-menu-dish">{menuKind(menu) ? <Dish kind={menuKind(menu)} /> : <Icon name="utensils" size={20} />}</span>
            <span className="rd-menu-name">
              {menuName(menu)}
              {/* 가게에서 그대로 보여 주고 주문할 수 있게 한국어 이름도 적는다 */}
              {isTranslated() && <span className="name-ko" lang="ko">{menu}</span>}
              {price && <strong className="rd-menu-price">{tr('{price}원', { price: price.toLocaleString(locale()) })}</strong>}
            </span>
          </li>
        ))}
      </ul>
      <p>{month && <>{tr('가격은 {month} 착한가격업소 자료예요.', { month })} </>}{tr('메뉴와 가격은 바뀔 수 있으니 가게에 확인해 주세요.')}</p>
    </section>
  )
}
