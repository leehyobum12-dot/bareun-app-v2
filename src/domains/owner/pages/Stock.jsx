// 재고: 남은 것을 세어 적으면, 다음에 셀 때까지 산 것을 더해 보여 준다
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { useToast } from '@/shared/ui/ToastProvider'
import { dayText } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import { TeamApi } from '../api/team.api'
import { useTeamSave } from '../hooks/useTeam'
import { supplyDraft } from '../lib/drafts'
import { counter, itemKey } from '../lib/supply'
import { STOCK_TEXT, stockRows } from '../lib/team'
import './owner.css'
import './supply.css'
import './team.css'

const TONE = { out: 'up', low: 'warn', ok: 'down', none: '' }
const number = (text) => text.replace(/[^\d.]/g, '').slice(0, 6)
const toQty = (text) => Math.min(9999, Math.round((Number(text) || 0) * 10) / 10)

function Row({ row, edit, onChange, onRemove }) {
  const { name, unit, have, bought, day, status } = row
  const word = counter(unit)
  const qty = edit?.qty ?? (have == null ? '' : String(have))
  const low = edit?.low ?? String(row.low)
  const step = (by) => onChange({ qty: String(Math.max(0, toQty(toQty(qty) + by))) })
  return (
    <li className="card sup-line">
      <div className="sup-line-top">
        <div className="sup-line-name">
          <strong>{name}</strong> <small>{unit}</small>
          <span className={`sup-tag ${TONE[status]}`}>{STOCK_TEXT[status]}</span>
        </div>
        <div className="sup-step">
          <button type="button" onClick={() => step(-1)} aria-label={`${name} 하나 빼기`}><Icon name="minus" /></button>
          <input value={qty} inputMode="decimal" placeholder="?" aria-label={`${name} 남은 수량 (${word})`} onFocus={(e) => e.target.select()}
            onChange={(e) => onChange({ qty: number(e.target.value) })} />
          <button type="button" onClick={() => step(1)} aria-label={`${name} 하나 더하기`}><Icon name="plus" /></button>
        </div>
      </div>
      <label className="sup-price">
        <span>이만큼 남으면 알려 주기</span>
        <input value={low} inputMode="decimal" aria-label={`${name} 알림 기준 (${word})`} onFocus={(e) => e.target.select()}
          onChange={(e) => onChange({ low: number(e.target.value) })} />
        <span>{word} 이하</span>
      </label>
      {day && (
        <div className="team-row-foot">
          <p>{dayText(day)}에 셌어요{bought > 0 && `. 그 뒤에 산 ${bought}${word}를 더했어요`}</p>
          <button type="button" onClick={onRemove}>지우기</button>
        </div>
      )}
    </li>
  )
}

export default function Stock({ store, supply, team, onOrder }) {
  const confirm = useConfirm()
  const toast = useToast()
  const { busy, save } = useTeamSave(store.id)
  const [edits, setEdits] = useState({})
  const [added, setAdded] = useState([])
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('')
  const rows = stockRows(team.stock, supply.items, supply.orders)
  const all = [...added.filter((a) => !rows.some((r) => r.key === a.key)), ...rows]
  const changed = all.filter((r) => edits[r.key] && (edits[r.key].qty ?? r.have ?? '') !== '')
  const short = rows.filter((r) => r.status === 'out' || r.status === 'low')

  const change = (key, patch) => setEdits((e) => ({ ...e, [key]: { ...e[key], ...patch } }))
  const add = (e) => {
    e.preventDefault()
    const item = { name: name.trim(), unit: unit.trim() }
    if (!item.name || !item.unit) return toast.error('품목 이름과 단위를 적어 주세요.')
    const key = itemKey(item)
    if (all.some((r) => r.key === key)) return toast.error('이미 있는 품목이에요.')
    setAdded((list) => [{ ...item, key, have: null, bought: 0, low: 1, day: null, status: 'none' }, ...list])
    setName('')
    setUnit('')
  }
  const submit = async () => {
    const items = changed.map((r) => ({ name: r.name, unit: r.unit, qty: toQty(edits[r.key].qty ?? r.have), low: toQty(edits[r.key].low ?? r.low) }))
    if (await save(() => TeamApi.saveStock(store.id, items), '재고를 적었어요.')) { setEdits({}); setAdded([]) }
  }
  const remove = async (row) => {
    if (await confirm(`‘${row.name}’ 재고 기록을 지울까요?`, { danger: true, confirmLabel: '지우기' })) await save(() => TeamApi.removeStock(store.id, row.key), '지웠어요.')
  }
  // 적다 만 발주가 있으면 덮어쓰지 않고 그 화면을 연다
  const orderShort = () => {
    if (!supplyDraft.get(store.id)) {
      const lines = short.map((r) => {
        const item = supply.items.find((i) => i.key === r.key)
        return { name: r.name, unit: r.unit, qty: String(item?.usual ?? 1), price: item?.last ? String(item.last.price) : '', place: item?.last?.place ?? '' }
      })
      supplyDraft.set({ storeId: store.id, form: { id: newId(), day: supply.today, lines } })
    }
    onOrder()
  }

  return (
    <OwnerPage title="재고" sub="남은 것만 세어 적으세요" className="stock-main" foot={changed.length > 0 && (
      <>
        <p><span>바꾼 품목</span><strong>{changed.length}개</strong></p>
        <Button size="lg" block disabled={busy} onClick={submit}>{busy ? '저장 중…' : '재고 저장'}</Button>
      </>
    )}>
      {short.length > 0 && <Button variant="soft" block onClick={orderShort}><Icon name="clipboard-list" />부족한 {short.length}개 발주 적기</Button>}
      {all.length > 0
        ? <ul className="sup-lines">{all.map((r) => <Row key={r.key} row={r} edit={edits[r.key]} onChange={(p) => change(r.key, p)} onRemove={() => remove(r)} />)}</ul>
        : <section className="card desk-card"><h2>품목을 더해 주세요</h2><p className="field-hint">발주를 기록하면 그 품목이 여기에 저절로 나타나요.</p></section>}
      <section className="card sup-add">
        <h2>품목 더하기</h2>
        <form onSubmit={add}>
          <div className="sup-add-row">
            <label><span className="label">품목 이름</span><input className="input" value={name} maxLength={30} placeholder="예) 쌀" onChange={(e) => setName(e.target.value)} /></label>
            <label><span className="label">단위</span><input className="input" value={unit} maxLength={20} placeholder="예) 20kg 포" onChange={(e) => setUnit(e.target.value)} /></label>
          </div>
          <Button type="submit" variant="soft" block><Icon name="plus" />더하기</Button>
        </form>
      </section>
    </OwnerPage>
  )
}
