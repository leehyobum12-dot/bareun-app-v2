// 관리자가 올린 공지. 닫으면 이 기기에서 다시 보이지 않는다
import { useState } from 'react'
import { useAppState } from '@/shared/hooks/useAppState'
import Icon from './Icon'
import { tr } from '@/core/i18n'

const KEY = 'notices-closed'
const readClosed = () => {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

export default function NoticeBar() {
  const { notices } = useAppState()
  const [closed, setClosed] = useState(readClosed)
  const notice = notices.find((n) => !closed.includes(n.id))
  if (!notice) return null

  const close = () => {
    const next = [...closed, notice.id].slice(-50)
    setClosed(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* 이번에만 닫힌다 */ }
  }
  return (
    <div className={`notice-bar ${notice.tone}`} role="status">
      <Icon name={notice.tone === 'warn' ? 'alert' : 'megaphone'} size={20} />
      <p>{notice.body}</p>
      <button type="button" onClick={close} aria-label={tr('공지 닫기')}><Icon name="close" size={18} /></button>
    </div>
  )
}
