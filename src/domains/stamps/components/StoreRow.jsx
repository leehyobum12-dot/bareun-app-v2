// 저장한 식당의 한 줄. children은 맨 앞에 놓이고, off는 useOffToday가 준 오늘의 상태
import Dish from '@/shared/ui/Dish'
import { OFF_LABEL } from '@/shared/utils/storeToday'
import { eventLine } from '@/shared/utils/storeEvent'
import { storeName, tr } from '@/core/i18n'

export default function StoreRow({ store, note, off, event, onOpen, action, label, onAction, busy, children }) {
  const text = (
    <>
      <Dish store={store} />
      <span><strong>{storeName(store.store_name)}</strong>{store.shown && OFF_LABEL[off] && <span className="off-today">{tr(OFF_LABEL[off])}</span>}<small>{store.shown ? note : tr('{note} · 지금은 볼 수 없는 식당', { note })}</small>{store.shown && event && <small className="st-event">{eventLine(event).split(' · ').map((part) => part.replaceAll(' ', '\u00a0')).join(' · ')}</small>}</span>
    </>
  )
  return (
    <li>
      {children}
      {store.shown
        ? <button type="button" className="st-open" onClick={() => onOpen(store.id)}>{text}</button>
        : <div className="st-open st-gone">{text}</div>}
      <button type="button" className="st-remove" disabled={busy} onClick={onAction} aria-label={label}>{action}</button>
    </li>
  )
}
