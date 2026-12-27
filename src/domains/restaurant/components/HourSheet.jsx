// 영업시간과 쉬는 날을 한 번에 하나씩 눌러서 답하는 창
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Button from '@/shared/ui/Button'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { storeName, tr } from '@/core/i18n'
import { useTellHours } from '../hooks/useTellHours'
import { ALL_DAY, CLOSE_TIMES, closedValue, dayName, OPEN_TIMES, WEEK } from '../lib/hourTips'
import './menuTips.css'

const TITLES = { open: '몇 시에 문을 여나요?', close: '몇 시에 문을 닫나요?', closed: '쉬는 날은 언제인가요?' }

/** ask: 물을 것 ['hours', 'closed'], mine: 전에 내가 알려 준 것 */
export default function HourSheet({ store, ask, mine, onClose }) {
  const steps = [...(ask.includes('hours') ? ['open', 'close'] : []), ...(ask.includes('closed') ? ['closed'] : [])]
  const [at, setAt] = useState(0)
  const [open, setOpen] = useState('')
  const [close, setClose] = useState('')
  const [days, setDays] = useState([])
  const [none, setNone] = useState(false)
  const tell = useTellHours(store.id, onClose)
  const cardRef = useRef(null)
  useModalA11y(cardRef, onClose, { initialFocusRef: cardRef })
  const step = steps[at]
  const last = at === steps.length - 1
  const hours = open === ALL_DAY ? ALL_DAY : open && close && open !== close ? `${open}~${close}` : null
  const closed = none ? 'none' : days.length ? closedValue(days) : null
  const send = (answer) => {
    if (!answer.hours && !answer.closed) return onClose()
    if (!tell.isPending) tell.mutate(answer)
  }
  // 마지막 질문이 아니면 누르자마자 다음으로 넘어간다
  const next = (skip = 1) => {
    if (at + skip < steps.length) setAt(at + skip)
    else send({ hours, closed })
  }
  const skip = () => {
    if (step === 'open') { setOpen(''); setClose(''); return next(2) }
    if (step === 'close') setClose('')
    else { setDays([]); setNone(false) }
    if (!last) return next()
    send({ hours: step === 'close' ? null : hours, closed: null })
  }
  const pickTime = (value) => {
    if (step === 'open') { setOpen(value); setClose(''); next() } else { setClose(value); if (!last) setAt(at + 1) }
  }
  const allDay = () => {
    setOpen(ALL_DAY)
    if (at + 2 < steps.length) setAt(at + 2)
    else send({ hours: ALL_DAY, closed })
  }
  const toggle = (day) => { setNone(false); setDays(days.includes(day) ? days.filter((d) => d !== day) : [...days, day]) }
  const chosen = step === 'open' ? open : close
  const times = step === 'open' ? OPEN_TIMES : CLOSE_TIMES

  return createPortal(
    <div className="confirm-overlay" onClick={(e) => { e.stopPropagation(); if (!open && !days.length && !none) onClose() }}>
      <div className="mt-sheet" ref={cardRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="ht-title" onClick={(e) => e.stopPropagation()}>
        <p className="ht-step">{storeName(store.store_name)}{steps.length > 1 && <span>{at + 1} / {steps.length}</span>}</p>
        <h2 id="ht-title" aria-live="polite">{tr(TITLES[step])}</h2>
        {step === 'closed' ? (
          <>
            <p className="mt-sub">{tr('여러 날을 고를 수 있어요.')}</p>
            <div className="ht-days">
              {WEEK.map((day) => <button key={day} type="button" className={`ht-chip ${days.includes(day) ? 'on' : ''}`} aria-pressed={days.includes(day)} aria-label={dayName(day)} onClick={() => toggle(day)}>{dayName(day, 'short')}</button>)}
            </div>
            <button type="button" className={`ht-chip ht-wide ${none ? 'on' : ''}`} aria-pressed={none} onClick={() => { setNone(!none); setDays([]) }}>{tr('쉬는 날이 없어요')}</button>
          </>
        ) : (
          <>
            <p className="mt-sub">{step === 'close' && open ? tr('여는 시간 {time}', { time: open }) : tr('아는 것만 답해도 괜찮아요.')}</p>
            <div className="ht-times">
              {times.map((time) => <button key={time} type="button" className={`ht-chip ${chosen === time ? 'on' : ''}`} aria-pressed={chosen === time} onClick={() => pickTime(time)}>{time}</button>)}
            </div>
            {step === 'open' && <button type="button" className="ht-chip ht-wide" onClick={allDay}>{tr('24시간 영업')}</button>}
            <label className="ht-other">
              {tr('다른 시간')}
              <input key={step} className="input" type="time" value={times.includes(chosen) || chosen === ALL_DAY ? '' : chosen}
                onChange={(e) => (step === 'open' ? (setOpen(e.target.value), setClose('')) : setClose(e.target.value))} />
            </label>
          </>
        )}
        <p className="mt-note">{tr('누가 알려 줬는지는 다른 손님에게 보이지 않아요.')}</p>
        <div className="mt-actions ht-actions">
          <Button type="button" variant="soft" onClick={skip}>{tr('모르겠어요')}</Button>
          {/* 시간 단추는 눌러서 넘어가고, 직접 고른 시간과 마지막 답만 이 단추로 보낸다 */}
          <Button type="button" disabled={tell.isPending || !(step === 'closed' ? closed : chosen)} onClick={() => next()}>{last ? tr('알려 주기') : tr('다음')}</Button>
        </div>
        {mine && Object.keys(mine).length > 0 && at === 0 && (
          <button type="button" className="mt-add" disabled={tell.isPending} onClick={() => tell.mutate(Object.fromEntries(ask.filter((kind) => mine[kind]).map((kind) => [kind, ''])))}>{tr('내가 알려 준 것 지우기')}</button>
        )}
      </div>
    </div>,
    document.body,
  )
}
