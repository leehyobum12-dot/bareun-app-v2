// 저장한 식당과 최근 다녀온 곳의 한 줄. children은 맨 앞에 놓인다
import Dish from '@/shared/ui/Dish'
import { storeName, tr } from '@/core/i18n'

export default function StoreRow({ store, note, onOpen, action, label, onAction, busy, children }) {
  const text = (
    <>
      <Dish store={store} />
      <span><strong>{storeName(store.store_name)}</strong><small>{store.shown ? note : tr('{note} · 지금은 볼 수 없는 식당', { note })}</small></span>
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
