// 가계부: 하루 매출과 지출을 적는다. 발주 금액과 급여 지급은 저절로 더해지므로 다시 적지 않는다
import { useState } from 'react'
import { Card, More, Score } from '@/domains/admin/components/UsageParts'
import { TimeChart } from '@/domains/admin/components/UsageCharts'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { addDays, dayText, dayWithYear, todayKst } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import { TeamApi } from '../api/team.api'
import { useTeamSave } from '../hooks/useTeam'
import { won } from '../lib/supply'
import { COSTS, SALES, categoryName, monthBook, monthList, shiftMonth } from '../lib/team'
import './owner.css'
import './supply.css'
import './desk.css'
import './team.css'

const digits = (text) => text.replace(/\D/g, '').slice(0, 9)
const comma = (text) => (text ? Number(text).toLocaleString('ko-KR') : '')
const short = (n) => (n ? `${Number((n / 10000).toFixed(0)).toLocaleString('ko-KR')}만` : '0')

const Bars = ({ rows, total }) => (
  <ul className="team-bars">
    {rows.filter((r) => r.amount > 0).map((r) => (
      <li key={r.key}>
        <div><span>{r.name}{r.auto > 0 && <small>{r.key === 'food' ? '발주 기록 포함' : '급여 지급 포함'}</small>}</span><b>{won(r.amount)}</b></div>
        <i style={{ width: `${Math.max(2, (r.amount / total) * 100)}%` }} aria-hidden="true" />
      </li>
    ))}
  </ul>
)

export default function MoneyBoard({ team, supply, onWrite }) {
  const today = todayKst()
  const [month, setMonth] = useState(today.slice(0, 7))
  const data = { ledger: team.ledger, orders: supply.orders, pays: team.pays }
  const book = monthBook(data, month)
  const prev = monthBook(data, shiftMonth(month, -1))
  const months = monthList(data, today).map((m) => monthBook(data, m))
  return (
    <OwnerPage title="가계부 현황" action={<Button size="sm" onClick={onWrite}><Icon name="plus" size={18} />적기</Button>}>
      <div className="team-month" role="group" aria-label="달 고르기">
        <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} disabled={month <= (months[0]?.month ?? month)} aria-label="이전 달">‹</button>
        <strong>{dayWithYear(month)}</strong>
        <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= today.slice(0, 7)} aria-label="다음 달">›</button>
      </div>
      <div className="usage-tiles usage-scores">
        <Score main icon="chart" label="남은 돈 (매출 − 지출)" text={`${book.profit < 0 ? '−' : ''}${won(Math.abs(book.profit))}`} note="적은 것만 셈해요" />
        <Score icon="tag" label="매출" text={won(book.salesTotal)} note={`${book.days}일 적었어요`} />
        <Score icon="clipboard-list" label="지출" text={won(book.costTotal)} note={prev.costTotal ? `지난달 ${won(prev.costTotal)}` : '지난달 기록 없음'} />
        <Score icon="users" label="지출 중 재료비·인건비" text={book.salesTotal ? `${Math.round(((book.costs[0].amount + book.costs[1].amount) / book.salesTotal) * 100)}%` : '-'} note="매출에서 차지하는 몫" />
      </div>
      {months.length > 1 && (
        <Card title="달마다 남은 돈" sub="마이너스인 달은 0으로 보여요">
          <TimeChart kind="bar" label="달마다 남은 돈" format={short}
            points={months.map((m) => ({ label: `${Number(m.month.slice(5))}월, ${won(m.profit)}`, short: `${Number(m.month.slice(5))}월`, value: Math.max(0, m.profit) }))} />
        </Card>
      )}
      {book.salesTotal > 0 && <Card title="매출은 어디서"><Bars rows={book.sales} total={book.salesTotal} /></Card>}
      {book.costTotal > 0 && <Card title="지출은 어디에" action={<More to="/owner" state={{ view: 'ledger' }}>내역</More>}><Bars rows={book.costs} total={book.costTotal} /></Card>}
      <p className="field-hint">장사를 살펴보기 위한 가계부예요. 세금 신고용 장부는 아니에요.</p>
    </OwnerPage>
  )
}

export function LedgerEntries({ store, team }) {
  const confirm = useConfirm()
  const { busy, save } = useTeamSave(store.id)
  const today = todayKst()
  const [kind, setKind] = useState('sales')
  const [day, setDay] = useState(today)
  const [sales, setSales] = useState({})
  const [cost, setCost] = useState({ category: 'rent', amount: '', memo: '' })
  const [ids, setIds] = useState(() => SALES.map(() => newId()).concat(newId()))
  const entries = team.ledger.slice(0, 60)
  const days = [...new Set(entries.map((e) => e.day))]

  const submit = async (e) => {
    e.preventDefault()
    const work = kind === 'sales'
      ? () => Promise.all(SALES.map(([category], i) => Number(sales[category]) && TeamApi.saveEntry(store.id, { id: ids[i], day, category, amount: Number(sales[category]) })))
      : () => TeamApi.saveEntry(store.id, { id: ids[SALES.length], day, category: cost.category, amount: Number(cost.amount), memo: cost.memo.trim() })
    if (await save(work, '적었어요.')) {
      setSales({})
      setCost((c) => ({ ...c, amount: '', memo: '' }))
      setIds(SALES.map(() => newId()).concat(newId()))
    }
  }
  const remove = async (entry) => {
    if (await confirm(`${dayText(entry.day)} ${categoryName[entry.category]} ${won(entry.amount)}을 지울까요?`, { danger: true, confirmLabel: '지우기' })) await save(() => TeamApi.removeEntry(entry.id), '지웠어요.')
  }
  const ready = kind === 'sales' ? Object.values(sales).some(Number) : Number(cost.amount) > 0

  return (
    <OwnerPage title="매출·지출 적기">
      <form className="card desk-card" onSubmit={submit}>
        <div className="desk-chips" role="group" aria-label="매출인지 지출인지">
          {[['sales', '매출'], ['cost', '지출']].map(([key, name]) => (
            <button key={key} type="button" className={`chip desk-chip ${kind === key ? 'on' : ''}`} aria-pressed={kind === key} onClick={() => setKind(key)}>{name}</button>
          ))}
        </div>
        <label><span className="label">날짜</span><input type="date" className="input" value={day} max={today} min={addDays(today, -366)} onChange={(e) => setDay(e.target.value)} /></label>
        {kind === 'sales' ? SALES.map(([key, name]) => (
          <label key={key}><span className="label">{name}(원)</span>
            <input className="input" inputMode="numeric" value={comma(sales[key])} placeholder="0" onChange={(e) => setSales((s) => ({ ...s, [key]: digits(e.target.value) }))} /></label>
        )) : (
          <>
            <label><span className="label">분류</span>
              <select className="select" value={cost.category} onChange={(e) => setCost((c) => ({ ...c, category: e.target.value }))}>
                {COSTS.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </select></label>
            {(cost.category === 'food' || cost.category === 'labor') && (
              <p className="field-hint">{cost.category === 'food' ? '발주 기록에 적은 재료값은 저절로 더해져요. 여기에는 따로 산 것만 적어 주세요.' : '직원 급여 지급에 적은 돈은 저절로 더해져요. 여기에는 그 밖의 인건비만 적어 주세요.'}</p>
            )}
            <label><span className="label">금액(원)</span><input className="input" inputMode="numeric" value={comma(cost.amount)} placeholder="0" onChange={(e) => setCost((c) => ({ ...c, amount: digits(e.target.value) }))} /></label>
            <label><span className="label">메모 (선택)</span><input className="input" value={cost.memo} maxLength={30} placeholder="예) 12월 월세" onChange={(e) => setCost((c) => ({ ...c, memo: e.target.value }))} /></label>
          </>
        )}
        <Button type="submit" size="lg" block disabled={busy || !day || !ready}>{busy ? '저장 중…' : '적기'}</Button>
      </form>
      {days.map((d) => (
        <section key={d} className="card desk-card">
          <h2>{dayText(d, { month: 'long', day: 'numeric', weekday: 'short' })}</h2>
          <ul className="team-list">
            {entries.filter((e) => e.day === d).map((e) => (
              <li key={e.id}>
                <span><strong>{categoryName[e.category]}</strong>{e.memo && <small>{e.memo}</small>}</span>
                <b className={e.kind === 'sales' ? 'team-plus' : ''}>{e.kind === 'sales' ? '+' : '−'}{won(e.amount)}</b>
                <button type="button" aria-label={`${categoryName[e.category]} ${won(e.amount)} 지우기`} disabled={busy} onClick={() => remove(e)}><Icon name="trash" size={18} /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </OwnerPage>
  )
}
