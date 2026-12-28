// 다녀온 날의 느낌과 한 줄을 적는 창. 가게 상세에서 '다녀왔어요'를 누른 뒤와 밥 일기에서 연다
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Button from '@/shared/ui/Button'
import Dish from '@/shared/ui/Dish'
import { useMediaQuery, WIDE_SCREEN } from '@/shared/hooks/useMediaQuery'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { dayText } from '@/shared/utils/day'
import { storeName, tr } from '@/core/i18n'
import { useWriteDiary } from '../hooks/useDiary'
import { feelings, MEMO_MAX } from '../lib/diary'
import Seal from './mobile/Seal'
import './diary.css'

export default function DiarySheet({ entry, onClose, onRemove }) {
  const [feeling, setFeeling] = useState(entry.feeling ?? null)
  const [memo, setMemo] = useState(entry.memo ?? '')
  const write = useWriteDiary(onClose)
  const cardRef = useRef(null)
  const wide = useMediaQuery(WIDE_SCREEN)
  const changed = feeling !== (entry.feeling ?? null) || memo.trim() !== (entry.memo ?? '')
  useModalA11y(cardRef, onClose, { initialFocusRef: cardRef })

  // 가게 상세 창 안에서 열려도 화면 전체를 덮게 body에 그린다. 누름이 상세 창까지 올라가 닫히지 않게 막는다
  return createPortal(
    <div className="confirm-overlay" onClick={(e) => { e.stopPropagation(); if (!changed) onClose() }}>
      <form className="di-sheet" ref={cardRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="di-sheet-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (changed && !write.isPending) write.mutate({ id: entry.id, feeling, memo }) }}>
        {entry.seal && !wide && <Seal className="seal-press" {...entry.seal} />}
        <h2 id="di-sheet-title">{tr('밥은 어땠어요?')}</h2>
        {/* 창 아래의 단추를 가리지 않게 도장 소식은 알림 대신 여기에 적는다 */}
        {entry.news && <p className="di-news" role="status">{entry.news}</p>}
        <div className="di-store">
          <Dish store={entry.store} />
          <span><strong>{storeName(entry.store.store_name)}</strong><small>{dayText(entry.on, { month: 'long', day: 'numeric', weekday: 'long' })}</small></span>
        </div>
        <div className="di-feel" role="group" aria-label={tr('느낌')}>
          {feelings().map(([key, label]) => (
            <button key={key} type="button" className={`chip ${feeling === key ? 'on' : ''}`} aria-pressed={feeling === key} onClick={() => setFeeling(feeling === key ? null : key)}>{label}</button>
          ))}
        </div>
        <label htmlFor="di-memo">{tr('한 줄 남기기')} <small>{tr('안 써도 괜찮아요')}</small></label>
        <textarea id="di-memo" className="textarea" rows={2} maxLength={MEMO_MAX} value={memo} onChange={(e) => setMemo(e.target.value)} aria-describedby="di-memo-note" />
        <p className="di-note"><span id="di-memo-note">{tr('나만 볼 수 있어요. 건강 정보나 다른 사람의 이름은 적지 마세요.')}</span><b>{memo.length}/{MEMO_MAX}</b></p>
        <div className="di-actions">
          <Button type="button" variant="soft" onClick={onClose}>{onRemove ? tr('닫기') : tr('나중에')}</Button>
          <Button type="submit" disabled={!changed || write.isPending}>{tr('일기에 남기기')}</Button>
        </div>
        {onRemove && <button type="button" className="di-remove" disabled={write.isPending} onClick={onRemove}>{tr('이 기록 지우기')}</button>}
      </form>
    </div>,
    document.body,
  )
}
