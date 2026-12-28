// 가게 상세: 영업시간과 쉬는 날 줄. 있는 값은 '맞아요 / 달라요'로 묻고, 없으면 알려 달라고 한다
import { useState } from 'react'
import { useAuth } from '@/domains/auth'
import Icon from '@/shared/ui/Icon'
import { tr } from '@/core/i18n'
import { factLines } from '../lib/facts'
import { formatClosed, formatHours, pickShown } from '../lib/hourTips'
import { useTellHours } from '../hooks/useTellHours'
import HourSheet from './HourSheet'
import './menuTips.css'

const TITLE = { hours: '영업시간', closed: '휴무' }
const FORMAT = { hours: formatHours, closed: formatClosed }

/** 가게에서 적지 않아 손님에게 물을 수 있는 것과, 각각 보여 줄 값 */
export function hourItems(store, facts) {
  // 서버가 받을 준비가 되었고, 사장님이 내려 달라고 하지 않은 식당에서만 묻는다
  const open = Boolean(facts && 'hour_tips' in facts)
  const kinds = [...(store.open_time ? [] : ['hours']), ...(store.closed_days ? [] : ['closed'])]
  return kinds.map((kind) => {
    const text = kind === 'hours' ? facts?.hours : facts?.closed_days
    const publicText = factLines(text).length ? text : null
    return { kind, open, publicText, shown: pickShown(publicText, facts?.hour_tips?.[kind]) }
  })
}

function useSheet(onJoin) {
  const { user } = useAuth()
  const [ask, setAsk] = useState(null)
  const start = (kinds) => (user ? setAsk(kinds) : onJoin('hours'))
  return { user, ask, start, close: () => setAsk(null) }
}

export default function HourRows({ store, facts, onJoin }) {
  const { user, ask, start, close } = useSheet(onJoin)
  const tell = useTellHours(store.id)
  const items = hourItems(store, facts)
  if (!items.some(({ shown }) => shown)) return null
  const confirm = (kind, value) => (user ? tell.mutate({ [kind]: value }) : onJoin('hours'))
  return (
    <>
      {items.map(({ kind, open, publicText, shown }) => {
        const mine = facts?.my_hours?.[kind]
        const oks = facts?.hour_oks?.[kind]
        if (!shown && !open) return null
        return (
          <div className="rd-row" key={kind}>
            <dt>{tr(TITLE[kind])}</dt>
            <dd>
              {shown?.source === 'public' && factLines(publicText).map((line, i) => <span key={i} lang={line.korean ? 'ko' : undefined}>{line.text}</span>)}
              {shown?.source === 'guest' && <span>{FORMAT[kind](shown.value)}{shown.people === 1 && <small className="mt-wait ht-inline">{tr('확인 전')}</small>}</span>}
              {shown?.source === 'public' && kind === 'hours' && <small>{store.phone ? tr('한국관광공사 자료예요. 가기 전에 전화로 확인해 주세요.') : tr('한국관광공사 자료예요. 전화번호가 아직 없으니 가기 전에 지도에서 확인해 주세요.')}</small>}
              {shown?.source === 'public' && oks > 0 && <small>{tr('손님 {count}명이 맞다고 했어요.', { count: oks })}</small>}
              {shown?.source === 'public' && shown.other && <small>{tr("손님 한 분은 '{value}'라고 알려 줬어요.", { value: FORMAT[kind](shown.other) })}</small>}
              {shown?.source === 'guest' && <small>{shown.people > 1 ? tr('손님 {count}명이 같게 알려 줬어요.', { count: shown.people }) : store.phone ? tr('손님 한 분이 알려 줬어요. 가기 전에 전화로 확인해 주세요.') : tr('손님 한 분이 알려 줬어요. 전화번호가 아직 없으니 가기 전에 지도에서 확인해 주세요.')}</small>}
              {open && !shown && <button type="button" className="ht-tell" onClick={() => start([kind])}><Icon name="plus" size={16} />{tr('알려 주기')}</button>}
              {open && shown && (mine ? (
                <button type="button" className="ht-tell" onClick={() => start([kind])}>{tr('내 답 고치기')}</button>
              ) : (
                <span className="ht-check" role="group" aria-label={tr('{title} 정보가 맞나요?', { title: tr(TITLE[kind]) })}>
                  <button type="button" disabled={tell.isPending} onClick={() => confirm(kind, shown.source === 'public' ? 'ok' : shown.value)}><Icon name="check" size={16} />{tr('맞아요')}</button>
                  <button type="button" onClick={() => start([kind])}>{tr('달라요')}</button>
                </span>
              ))}
            </dd>
          </div>
        )
      })}
      {ask && <HourSheet store={store} ask={ask} mine={facts.my_hours} onClose={close} />}
    </>
  )
}

/** 영업시간도 쉬는 날도 모르는 가게에서만 보이는 큰 단추 */
export function HourAsk({ store, facts, onJoin }) {
  const { ask, start, close } = useSheet(onJoin)
  const items = hourItems(store, facts)
  if (!items.length || items.some(({ shown, open }) => shown || !open)) return null
  return (
    <>
      <button type="button" className="mt-ask" onClick={() => start(items.map(({ kind }) => kind))}>
        <Icon name="calendar" size={22} />
        <span><strong>{items[0].kind === 'hours' ? tr('영업시간을 알려 주세요') : tr('쉬는 날을 알려 주세요')}</strong><small>{tr('몇 번 누르면 끝나요.')}</small></span>
        <Icon name="chevron-right" size={18} />
      </button>
      {ask && <HourSheet store={store} ask={ask} mine={facts.my_hours} onClose={close} />}
    </>
  )
}
