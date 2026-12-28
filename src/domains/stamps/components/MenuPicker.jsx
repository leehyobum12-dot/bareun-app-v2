// 일기의 먹은 메뉴. 가게의 메뉴를 눌러 고르면 가격까지 채워지고, 없는 메뉴는 직접 적는다
import { useState } from 'react'
import Icon from '@/shared/ui/Icon'
import { menuList } from '@/shared/utils/menu'
import { menuPrices, sameMenu } from '@/domains/restaurant/lib/facts'
import { digits } from '@/domains/restaurant/lib/menuTips'
import { locale, menuName, tr } from '@/core/i18n'
import { MENU_MAX, MENU_NAME_MAX, menuTotal, readMenus } from '../lib/diary'

const SHOWN = 8 // 메뉴가 많은 가게에서 창이 길어지지 않게 먼저 보여 주는 수
const won = (price) => Number(price).toLocaleString(locale())

/** rows: lib/diary.js의 menuRows 모양 */
export default function MenuPicker({ store, facts, rows, onChange }) {
  const [all, setAll] = useState(false)
  const menus = menuPrices(menuList(store.main_menu), facts?.prices, facts?.tips).filter(({ name }) => name.length <= MENU_NAME_MAX)
  const at = (name) => rows.findIndex((row) => sameMenu(row.name) === sameMenu(name))
  const full = rows.length >= MENU_MAX
  const total = menuTotal(readMenus(rows).menus)
  const change = (i, part) => onChange(rows.map((row, n) => (n === i ? { ...row, ...part } : row)))
  const drop = (i) => onChange(rows.filter((_, n) => n !== i))
  const add = (name, price, typed) => onChange([...rows, { name, price: price ? String(price) : '', typed }])

  return (
    <section className="df-part" aria-labelledby="df-menu">
      <h3 id="df-menu">{tr('먹은 메뉴')}</h3>
      {menus.length > 0 && (
        <div className="df-chips">
          {(all ? menus : menus.slice(0, SHOWN)).map(({ name, price }) => {
            const i = at(name)
            return (
              <button key={name} type="button" className={`chip ${i >= 0 ? 'on' : ''}`} aria-pressed={i >= 0} disabled={full && i < 0} onClick={() => (i >= 0 ? drop(i) : add(name, price, false))}>
                {menuName(name)}{price && <small>{tr('{price}원', { price: won(price) })}</small>}
              </button>
            )
          })}
          {!all && menus.length > SHOWN && <button type="button" className="chip df-more" onClick={() => setAll(true)}>{tr('메뉴 {n}개 더 보기', { n: menus.length - SHOWN })}</button>}
        </div>
      )}
      {rows.length > 0 && (
        <ul className="df-rows">
          {rows.map((row, i) => (
            <li key={i}>
              {row.typed
                ? <input className="input" value={row.name} maxLength={MENU_NAME_MAX} autoComplete="off" aria-label={tr('메뉴 이름')} placeholder={tr('메뉴 이름')} onChange={(e) => change(i, { name: e.target.value })} />
                : <span>{menuName(row.name)}</span>}
              <span className="df-price">
                <input className="input" inputMode="numeric" autoComplete="off" value={row.price && won(row.price)} placeholder={tr('가격')}
                  aria-label={row.name ? tr('{menu} 가격', { menu: menuName(row.name) }) : tr('가격')} onChange={(e) => change(i, { price: digits(e.target.value) })} />
                <i>{tr('원')}</i>
              </span>
              <button type="button" className="df-drop" aria-label={row.name ? tr('{menu} 빼기', { menu: menuName(row.name) }) : tr('이 줄 빼기')} onClick={() => drop(i)}><Icon name="close" size={18} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="df-under">
        {!full && <button type="button" className="df-add" onClick={() => add('', null, true)}><Icon name="plus" size={18} />{tr('메뉴 직접 적기')}</button>}
        {total && <p>{tr('합계')} <b>{tr('{price}원', { price: won(total) })}</b></p>}
      </div>
    </section>
  )
}
