// 발주 기록하기와 고치기
import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { SupplyApi } from '../api/supply.api'
import { addDays, counter, dayText, itemKey, orderTotal, won } from '../lib/supply'
import { clearSupplyDraft, getSupplyDraft, setSupplyDraft } from '../lib/supplyDraft'
import './owner.css'
import './supply.css'

const MAX_QTY = 9999
const toQty = (text) => Math.min(MAX_QTY, Math.round((Number(text) || 0) * 10) / 10)
const digits = (text) => text.replace(/\D/g, '').slice(0, 8)
const lineOf = ({ name, unit, usual, last }) => ({ name, unit, qty: String(usual), price: last ? String(last.price) : '' })
const newId = () => crypto.randomUUID?.()
  ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16))

function Line({ line, known, onChange }) {
  const { name, unit, qty, price } = line
  const unitWord = counter(unit)
  const amount = toQty(qty)
  const step = (by) => onChange({ ...line, qty: String(Math.max(0, toQty(amount + by))) })
  return (
    <li className={`card sup-line ${amount ? '' : 'off'}`}>
      <div className="sup-line-top">
        <div className="sup-line-name">
          <strong>{name}</strong> <small>{unit}</small>
          {known && <span className="sup-tag">{known.enough ? '평소' : '지난번'} {known.usual}{unitWord}</span>}
        </div>
        <div className="sup-step">
          <button type="button" onClick={() => step(-1)} disabled={!amount} aria-label={`${name} 하나 빼기`}><Icon name="minus" /></button>
          <input value={qty} inputMode="decimal" aria-label={`${name} 수량 (${unitWord})`} onFocus={(e) => e.target.select()}
            onChange={(e) => onChange({ ...line, qty: e.target.value.replace(/[^\d.]/g, '').slice(0, 6) })}
            onBlur={() => onChange({ ...line, qty: String(amount) })} />
          <button type="button" onClick={() => step(1)} aria-label={`${name} 하나 더하기`}><Icon name="plus" /></button>
        </div>
      </div>
      {amount ? (
        <label className="sup-price">
          <span>1{unitWord} 가격</span>
          <input value={price && Number(price).toLocaleString('ko-KR')} inputMode="numeric" placeholder="몰라도 돼요"
            onChange={(e) => onChange({ ...line, price: digits(e.target.value) })} />
          <span>원</span>
        </label>
      ) : <p className="sup-off">이번에는 안 사요. 저장하면 빠져요.</p>}
    </li>
  )
}

function AddItem({ choices, taken, onAdd }) {
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('')
  const [error, setError] = useState('')
  const add = (e) => {
    e.preventDefault()
    const item = { name: name.trim(), unit: unit.trim() }
    if (!item.name || !item.unit) return setError('품목 이름과 단위를 적어 주세요.')
    if (taken.has(itemKey(item))) return setError('이미 위에 있는 품목이에요.')
    onAdd(choices.find((c) => c.key === itemKey(item)) ?? { ...item, usual: 1, last: null })
    setName('')
    setUnit('')
    setError('')
  }
  const word = name.replace(/\s/g, '')
  const shown = choices.filter((c) => c.name.replace(/\s/g, '').includes(word)).slice(0, 12)
  return (
    <section className="card sup-add">
      <h2>품목 더하기</h2>
      {shown.length > 0 && (
        <>
          <p className="field-hint">전에 적은 품목은 누르면 바로 들어가요.</p>
          <div className="ow-tag-grid">
            {shown.map((c) => (
              <button key={c.key} type="button" className="chip sup-chip" onClick={() => { onAdd(c); setName(''); setError('') }}>
                {c.name} <small>{c.unit}</small>
              </button>
            ))}
          </div>
        </>
      )}
      <form onSubmit={add}>
        <div className="sup-add-row">
          <label><span className="label">품목 이름</span>
            <input className="input" value={name} maxLength={30} placeholder="예) 양파" onChange={(e) => setName(e.target.value)} /></label>
          <label><span className="label">단위</span>
            <input className="input" value={unit} maxLength={20} placeholder="예) 15kg 망" onChange={(e) => setUnit(e.target.value)} /></label>
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <p className="field-hint">단위에 무게를 적으면 1kg 가격을 비교해 드려요.</p>
        <Button type="submit" variant="soft" block><Icon name="plus" />더하기</Button>
      </form>
    </section>
  )
}

/** order가 있으면 고치기, 없으면 새로 적기 */
export default function SupplyOrder({ store, supply, order, onBack, onDone }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const { items: known, suggested, today, rhythm } = supply
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState(() => {
    if (order) {
      return { id: order.id, day: order.day, lines: order.items.map((i) => ({ ...i, qty: String(i.qty), price: i.price ? String(i.price) : '' })) }
    }
    const draft = getSupplyDraft(store.id)
    if (draft) return draft.form
    // 오늘 이미 적었다면 빠뜨린 것을 더 적는 중이므로 평소 수량을 또 채우지 않는다
    return { id: newId(), day: today, lines: rhythm.last === today ? [] : suggested.map(lineOf) }
  })
  const [changed, setChanged] = useState(() => !order && Boolean(getSupplyDraft(store.id)))
  const saved = useRef(false)
  useEffect(() => {
    if (changed && !order && !saved.current) setSupplyDraft({ storeId: store.id, form })
  }, [changed, form, order, store.id])

  const change = (patch) => { setChanged(true); setForm((f) => ({ ...f, ...patch(f) })) }
  const filled = form.lines.map((l) => ({ name: l.name, unit: l.unit, qty: toQty(l.qty), price: Number(l.price) || null })).filter((l) => l.qty > 0)
  const taken = new Set(form.lines.map(itemKey))
  const noPrice = filled.filter((l) => !l.price).length

  const finish = async (message) => {
    saved.current = true
    if (!order) clearSupplyDraft()
    await queryClient.invalidateQueries({ queryKey: ['owner', 'supply', store.id] })
    toast.success(message)
    onDone()
  }
  const run = async (work, message) => {
    setBusy(true)
    try {
      await work()
      await finish(message)
    } catch (e) {
      toast.error(e.message)
      setBusy(false)
    }
  }
  const save = () => {
    if (!form.day || form.day > today || form.day < addDays(today, -730)) return toast.error('발주한 날짜를 확인해 주세요.')
    run(() => SupplyApi.save({ id: form.id, storeId: store.id, day: form.day, items: filled }), '발주를 기록했어요.')
  }
  const remove = () => {
    if (window.confirm(`${dayText(order.day)} 발주 기록을 지울까요?\n\n지우면 되돌릴 수 없어요.`)) run(() => SupplyApi.remove(order.id), '기록을 지웠어요.')
  }
  const discard = () => {
    if (!window.confirm('적던 내용을 지우고 처음부터 다시 적을까요?')) return
    clearSupplyDraft()
    setChanged(false)
    setForm({ id: newId(), day: today, lines: rhythm.last === today ? [] : suggested.map(lineOf) })
  }

  return (
    <MobileFrame>
      <header className="ow-subheader">
        <button className="ow-back" onClick={onBack} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>
        <h1>{order ? '발주 기록 고치기' : '발주 기록하기'}</h1>
      </header>
      <main className="ow-main sup-main">
        <div className="sup-day">
          <label htmlFor="sup-day">발주한 날</label>
          <input id="sup-day" type="date" className="input" value={form.day} max={today} min={addDays(today, -730)}
            onChange={(e) => change(() => ({ day: e.target.value }))} />
        </div>
        {!order && form.lines.length > 0 && !changed && <p className="field-hint">평소 수량을 미리 채워 뒀어요. 다른 것만 고치세요.</p>}
        <ul className="sup-lines">
          {form.lines.map((line, i) => (
            <Line key={itemKey(line)} line={line} known={known.find((k) => k.key === itemKey(line))}
              onChange={(next) => change((f) => ({ lines: f.lines.map((l, j) => (j === i ? next : l)) }))} />
          ))}
        </ul>
        {form.lines.length < 60 && (
          <AddItem choices={known.filter((k) => !taken.has(k.key))} taken={taken}
            onAdd={(item) => change((f) => ({ lines: [...f.lines, lineOf(item)] }))} />
        )}
        {order && <Button variant="danger-ghost" block onClick={remove} disabled={busy}><Icon name="trash" />이 기록 지우기</Button>}
        {!order && changed && <Button variant="ghost" block onClick={discard} disabled={busy}>처음부터 다시 적기</Button>}
        <p className="field-hint">이 기록은 사장님만 볼 수 있어요. 실제 주문은 거래처에 따로 해 주세요.</p>
      </main>
      <footer className="sup-foot">
        <div className="sup-foot-in">
          <p>
            <span>품목 {filled.length}개{noPrice > 0 && filled.length > 0 && `, 가격 없는 ${noPrice}개 빼고`}</span>
            <strong>{won(orderTotal(filled))}</strong>
          </p>
          <Button size="lg" block onClick={save} disabled={busy || !filled.length}>{busy ? '저장 중…' : '기록 저장'}</Button>
        </div>
      </footer>
    </MobileFrame>
  )
}
