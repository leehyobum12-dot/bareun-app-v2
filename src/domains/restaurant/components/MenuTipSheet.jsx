// 손님이 메뉴판을 보고 메뉴와 가격을 알려 주는 창
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { locale, menuName, storeName, tr } from '@/core/i18n'
import { useTellMenu } from '../hooks/useTellMenu'
import { blankRow, digits, NAME_MAX, readTips, startRows, TIP_ROWS } from '../lib/menuTips'
import './menuTips.css'

const won = (price) => Number(price).toLocaleString(locale())

export default function MenuTipSheet({ store, menus, mine, onClose }) {
  // 아는 메뉴는 가격만 적으면 되게 먼저 늘어놓고, 메뉴를 모르는 가게는 빈 줄로 시작한다
  const [rows, setRows] = useState(() => startRows(menus, mine))
  const tell = useTellMenu(store.id, onClose)
  const [checked, setChecked] = useState(false) // 가격을 적는 중에 틀렸다고 하지 않게, 보내려고 할 때부터 알린다
  const cardRef = useRef(null)
  const { tips, error } = readTips(rows)
  const touched = rows.some((row) => row.price !== (row.before ?? '') || (!row.known && row.name.trim()))
  useModalA11y(cardRef, onClose, { initialFocusRef: cardRef })
  const change = (at, part) => setRows(rows.map((row, i) => (i === at ? { ...row, ...part } : row)))

  return createPortal(
    <div className="confirm-overlay" onClick={(e) => { e.stopPropagation(); if (!touched) onClose() }}>
      <form className="mt-sheet" ref={cardRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="mt-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); setChecked(true); if (tips.length && !error && !tell.isPending) tell.mutate(tips) }}>
        <h2 id="mt-title">{tr('메뉴판에 적힌 가격을 알려 주세요')}</h2>
        <p className="mt-sub">{storeName(store.store_name)} · {tr('아는 것만 적어도 괜찮아요.')}</p>
        <ul className="mt-rows">
          {rows.map((row, i) => (
            <li key={i}>
              {row.known
                ? <span className="mt-name">{menuName(row.name)}</span>
                : <input className="input" value={row.name} maxLength={NAME_MAX} autoComplete="off" aria-label={tr('메뉴 이름')} placeholder={tr('메뉴 이름')} onChange={(e) => change(i, { name: e.target.value })} />}
              <span className="mt-price">
                <input className="input" inputMode="numeric" autoComplete="off" value={row.price && won(row.price)} placeholder={tr('가격')}
                  aria-label={row.name ? tr('{menu} 가격', { menu: menuName(row.name) }) : tr('가격')} onChange={(e) => change(i, { price: digits(e.target.value) })} />
                <i>{tr('원')}</i>
              </span>
              {row.guess && (
                <button type="button" className={`mt-same ${row.price === row.guess ? 'on' : ''}`} aria-pressed={row.price === row.guess}
                  onClick={() => change(i, { price: row.price === row.guess ? row.before : row.guess })}>
                  <Icon name="check" size={16} />{tr('{price}원이 맞아요', { price: won(row.guess) })}
                </button>
              )}
            </li>
          ))}
        </ul>
        {rows.length < TIP_ROWS && <button type="button" className="mt-add" onClick={() => setRows([...rows, blankRow()])}><Icon name="plus" size={18} />{tr('메뉴 더하기')}</button>}
        {checked && error && <p className="mt-error" role="alert">{error}</p>}
        <p className="mt-note">{tr('누가 알려 줬는지는 다른 손님에게 보이지 않아요.')}</p>
        <div className="mt-actions">
          <Button type="button" variant="soft" onClick={onClose}>{tr('닫기')}</Button>
          <Button type="submit" disabled={!(tips.length || error) || tell.isPending}>{tr('알려 주기')}</Button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
