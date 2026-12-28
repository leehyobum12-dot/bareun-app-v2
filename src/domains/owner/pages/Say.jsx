// 말로 적기: 휴대폰 키보드의 마이크로 적은 말을 나눠 보여 주고, 확인한 것만 저장한다.
// 녹음은 앱에 들어오지 않고, 나누는 것도 휴대폰 안에서 한다 (lib/say.js).
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import { useToast } from '@/shared/ui/ToastProvider'
import { addDays, dayText } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import { SupplyApi } from '../api/supply.api'
import { TeamApi } from '../api/team.api'
import { sayDraft } from '../lib/drafts'
import { readSay } from '../lib/say'
import { counter, itemKey, won } from '../lib/supply'
import { COSTS, SALES, stockRows, workedMinutes } from '../lib/team'
import './owner.css'
import './supply.css'
import './desk.css'
import './team.css'
import './say.css'

const EXAMPLES = ['양파 두 망 3만 원에 샀어', '카드 매출 32만 원', '식용유 두 통 남았어']
const TAG = { buy: '발주', stock: '재고', shift: '직원 근무', sales: '매출', cost: '지출' }
const decimal = (text) => text.replace(/[^\d.]/g, '').slice(0, 6)
const digits = (text) => text.replace(/\D/g, '').slice(0, 8)
const comma = (text) => (text ? Number(text).toLocaleString('ko-KR') : '')
const toQty = (text) => Math.min(9999, Math.round((Number(text) || 0) * 10) / 10)

/** 읽은 것을 고칠 수 있는 칸으로. 번호는 여기서 정해, 저장이 끊겨 다시 눌러도 두 번 쌓이지 않는다 */
const toForm = (item, shifts) => {
  if (item.type === 'shift') {
    const before = shifts.find((s) => s.staff === item.staff && s.day === item.day)
    // 이미 적은 근무가 있으면 말하지 않은 시간은 적어 둔 것을 지킨다
    const keep = (key, word) => (before && item.filled.includes(word) ? before[key] : item[key])
    return { ...item, id: before?.id ?? newId(), before, start: keep('start', '시작'), end: keep('end', '끝'), rest: before?.rest ?? item.rest }
  }
  if (item.type === 'buy') return { ...item, id: newId(), qty: String(item.qty), total: item.total ? String(item.total) : '' }
  if (item.type === 'stock') return { ...item, id: newId(), qty: String(item.qty) }
  return { ...item, id: newId(), amount: String(item.amount) }
}

/** 서버가 받지 않는 큰 값. 저장을 눌러 오류를 보기 전에 알려 준다 */
const tooBig = (f) => {
  if (f.type === 'buy' || f.type === 'stock') {
    if (Number(f.qty) > 9999) return '수량은 9,999까지 적을 수 있어요.'
    return f.type === 'buy' && Number(f.total) / (toQty(f.qty) || 1) > 99_999_999 ? '하나 값은 1억 원 아래로 적어 주세요.' : ''
  }
  return (f.type === 'sales' || f.type === 'cost') && Number(f.amount) > 1e9 ? '금액은 10억 원까지 적을 수 있어요.' : ''
}

const ready = (f) => {
  if (tooBig(f)) return false
  if (f.type === 'shift') return Boolean(f.start && f.end && f.start !== f.end)
  if (f.type === 'buy') return Boolean(f.name.trim() && f.unit.trim() && toQty(f.qty) > 0)
  if (f.type === 'stock') return Boolean(f.name.trim() && f.unit.trim() && f.qty !== '')
  if (f.type === 'event') return Boolean(f.title.trim() && f.day)
  return Number(f.amount) > 0
}

const Field = ({ label, ...props }) => (
  <label><span className="label">{label}</span><input className="input" {...props} /></label>
)

function Fields({ form, put }) {
  const word = form.unit ? counter(form.unit) : ''
  if (form.type === 'shift') {
    return (
      <div className="say-fields two">
        <Field label="시작" type="time" value={form.start} onChange={(e) => put({ start: e.target.value })} />
        <Field label="끝" type="time" value={form.end} onChange={(e) => put({ end: e.target.value })} />
      </div>
    )
  }
  if (form.type === 'buy' || form.type === 'stock') {
    return (
      <div className="say-fields">
        <Field label="품목" value={form.name} maxLength={30} onChange={(e) => put({ name: e.target.value })} />
        <Field label={form.type === 'buy' ? '수량' : '남은 수량'} inputMode="decimal" value={form.qty} onChange={(e) => put({ qty: decimal(e.target.value) })} />
        <Field label="단위" value={form.unit} maxLength={20} onChange={(e) => put({ unit: e.target.value })} />
        {form.type === 'buy' && (
          <Field label={`낸 돈(원), 모두 합쳐`} inputMode="numeric" placeholder="몰라도 돼요" value={comma(form.total)} onChange={(e) => put({ total: digits(e.target.value) })} />
        )}
        {form.type === 'buy' && Number(form.total) > 0 && toQty(form.qty) > 0 && <p className="field-hint">1{word} {won(Number(form.total) / toQty(form.qty))}으로 적어요</p>}
      </div>
    )
  }
  return (
    <div className="say-fields two">
      <label><span className="label">분류</span>
        <select className="select" value={form.category} onChange={(e) => put({ category: e.target.value })}>
          {(form.type === 'sales' ? SALES : COSTS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select></label>
      <Field label="금액(원)" inputMode="numeric" value={comma(form.amount)} onChange={(e) => put({ amount: digits(e.target.value) })} />
    </div>
  )
}

function note(form, today, ledger) {
  if (tooBig(form)) return tooBig(form)
  if (form.type === 'stock' && form.fresh) return '처음 적는 품목이에요. 이름과 단위를 확인해 주세요.'
  if (form.type === 'shift') {
    if (!form.start || !form.end) return '시간을 채워 주세요'
    if (form.before) return `이미 적은 ${form.before.start} ~ ${form.before.end} 근무를 고쳐요`
    return form.filled.length ? `말하지 않은 ${form.filled.join('·')} 시간은 평소 시간으로 넣었어요` : ''
  }
  if (form.type === 'sales' && ledger.some((e) => e.day === form.day && e.category === form.category)) return '이 날 같은 매출이 이미 있어요. 저장하면 더해져요.'
  return ''
}

/** 저장하고, 되돌리는 일들을 돌려준다 */
async function saveAll(storeId, forms, { team, supply }) {
  const undo = []
  const buys = forms.filter((f) => f.type === 'buy')
  for (const day of new Set(buys.map((f) => f.day))) {
    const lines = buys.filter((f) => f.day === day)
    const id = lines[0].orderId
    await SupplyApi.save({ id, storeId, day, items: lines.map((f) => ({
      name: f.name.trim(), unit: f.unit.trim(), qty: toQty(f.qty), place: null,
      price: Number(f.total) ? Math.max(1, Math.round(Number(f.total) / toQty(f.qty))) : null,
    })) })
    undo.push(() => SupplyApi.remove(id))
  }
  const stock = forms.filter((f) => f.type === 'stock')
  if (stock.length) {
    const before = stockRows(team.stock, supply.items, supply.orders)
    await TeamApi.saveStock(storeId, stock.map((f) => ({ name: f.name.trim(), unit: f.unit.trim(), qty: toQty(f.qty), low: f.low })))
    for (const f of stock) {
      const old = before.find((r) => r.key === itemKey(f) && r.day)
      undo.push(() => (old ? TeamApi.saveStock(storeId, [{ name: old.name, unit: old.unit, qty: Math.max(0, old.have), low: old.low }]) : TeamApi.removeStock(storeId, itemKey(f))))
    }
  }
  for (const f of forms.filter((x) => x.type === 'shift')) {
    const rest = workedMinutes({ start: f.start, end: f.end }) > f.rest ? f.rest : 0
    await TeamApi.saveShift({ id: f.id, staff: f.staff, day: f.day, start: f.start, end: f.end, rest })
    undo.push(() => (f.before ? TeamApi.saveShift(f.before) : TeamApi.removeShift(f.id)))
  }
  for (const f of forms.filter((x) => x.type === 'sales' || x.type === 'cost')) {
    await TeamApi.saveEntry(storeId, { id: f.id, day: f.day, category: f.category, amount: Number(f.amount), memo: f.memo })
    undo.push(() => TeamApi.removeEntry(f.id))
  }
  for (const f of forms.filter((x) => x.type === 'event')) {
    await TeamApi.saveEvent(storeId, { id: f.id, day: f.day, at: null, title: f.title.trim() })
    undo.push(() => TeamApi.removeEvent(f.id))
  }
  return undo
}

export default function Say({ store, supply, team }) {
  const navigate = useNavigate()
  const { state: nav } = useLocation()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [text, setText] = useState(() => sayDraft.get(store.id)?.text ?? '')
  const [result, setResult] = useState(null) // { forms, other }
  const [saved, setSaved] = useState(null)   // { count, undo }
  const [busy, setBusy] = useState(false)
  const { today } = supply
  const staff = team.staff.filter((p) => !p.leftOn)
  const examples = staff.length ? [...EXAMPLES, `${staff[0].name} 11시에 출근했어`] : EXAMPLES

  const write = (value) => { setText(value); sayDraft.set({ storeId: store.id, text: value }) }
  const refresh = () => Promise.all(['supply', 'team'].map((key) => queryClient.invalidateQueries({ queryKey: ['owner', key, store.id] })))
  const split = () => {
    const known = [...team.stock, ...supply.items]
    const read = readSay(text, { staff, known, today })
    if (!read.items.length) return toast.error('나눠 적을 것을 찾지 못했어요. 품목과 수량, 금액을 함께 말해 주세요.')
    // 같은 날 산 것은 발주 한 건이 된다. 품목을 빼도 번호가 바뀌지 않게 여기서 정한다
    const orders = {}
    const forms = read.items.map((item) => toForm(item, team.shifts)).map((f) => (f.type === 'buy' ? { ...f, orderId: (orders[f.day] ??= newId()) } : f))
    setResult({ forms, corrected: read.corrected, other: read.other.map((o) => ({ ...o, id: newId(), on: o.todo })) })
    // 확인 화면도 방문 기록에 남긴다. 휴대폰의 뒤로 가기가 적던 화면으로 돌아온다
    navigate('/owner', { state: { view: 'say', check: true } })
    window.scrollTo(0, 0)
  }
  const back = () => navigate(-1)
  const run = async (work) => {
    setBusy(true)
    try { await work() } catch (e) { toast.error(e.message) } finally { await refresh(); setBusy(false) }
  }
  const save = () => run(async () => {
    const all = [...result.forms, ...result.other.filter((o) => o.on).map((o) => ({ ...o, type: 'event' }))]
    const undo = await saveAll(store.id, all, { team, supply })
    sayDraft.clear()
    setSaved({ count: all.length, undo })
    back()
  })
  const undo = () => run(async () => {
    for (const back of saved.undo) await back()
    setSaved(null)
    setResult(null)
    sayDraft.set({ storeId: store.id, text })
    toast.success('되돌렸어요.')
  })

  if (saved) {
    return (
      <OwnerPage title="말로 적기">
        <section className="card desk-card" role="status">
          <h2>{saved.count}건을 저장했어요</h2>
          <Button size="lg" block onClick={() => navigate('/owner', { replace: true })}>오늘 한눈에 보기</Button>
          <Button variant="soft" block onClick={() => { setSaved(null); setResult(null); setText('') }}>이어서 적기</Button>
          <Button variant="ghost" block disabled={busy} onClick={undo}>방금 저장한 것 되돌리기</Button>
        </section>
      </OwnerPage>
    )
  }

  if (!result || !nav?.check) {
    return (
      <OwnerPage title="말로 적기" sub="키보드의 마이크를 누르고 말하세요">
        <section className="card desk-card">
          <textarea className="input say-box" value={text} maxLength={500} autoFocus aria-label="적을 말"
            placeholder="예) 양파 두 망 3만 원에 샀고, 민수는 오늘 11시에 나왔어" onChange={(e) => write(e.target.value)} />
          <Button size="lg" block disabled={!text.trim()} onClick={split}>나눠 적기</Button>
          <p className="field-hint">녹음은 앱에 들어오지 않아요. 글로 써도 돼요.</p>
        </section>
        <section className="card desk-card">
          <h2>이렇게 말해 보세요</h2>
          <div className="say-examples">
            {examples.map((example) => (
              <button key={example} type="button" className="chip sup-chip" onClick={() => write(text ? `${text.trim()}. ${example}` : example)}>{example}</button>
            ))}
          </div>
        </section>
      </OwnerPage>
    )
  }

  const { forms, other } = result
  const events = other.filter((o) => o.on).map((o) => ({ ...o, type: 'event' }))
  const count = forms.length + events.length
  const putOther = (id, patch) => setResult((r) => ({ ...r, other: r.other.map((o) => (o.id === id ? { ...o, ...patch } : o)) }))
  const put = (id, patch) => setResult((r) => ({ ...r, forms: r.forms.map((f) => (f.id === id ? { ...f, ...patch } : f)) }))
  const drop = (id) => (result.forms.length === 1 ? back() : setResult((r) => ({ ...r, forms: r.forms.filter((f) => f.id !== id) })))
  return (
    <OwnerPage title="확인해 주세요" sub="저장을 눌러야 적혀요" onBack={back} foot={(
      <Button size="lg" block disabled={busy || ![...forms, ...events].every(ready)} onClick={save}>{busy ? '저장 중…' : `${count}건 저장하기`}</Button>
    )}>
      {result.corrected && <p className="field-hint">고쳐 말한 것은 마지막 값으로 넣었어요. 숫자를 한 번 더 봐 주세요.</p>}
      {forms.map((form) => (
        <section key={form.id} className="card desk-card" aria-label={`${TAG[form.type]}: ${form.text}`}>
          <div className="say-head">
            <span className="sup-tag">{TAG[form.type]}</span>
            <strong>{form.type === 'shift' ? form.name : ''}{form.day !== today && ` ${dayText(form.day)}`}</strong>
            <button type="button" onClick={() => drop(form.id)}>빼기</button>
          </div>
          <p className="say-quote">“{form.text}”</p>
          <Fields form={form} put={(patch) => put(form.id, patch)} />
          {note(form, today, team.ledger) && <p className="field-hint">{note(form, today, team.ledger)}</p>}
        </section>
      ))}
      {other.length > 0 && (
        <section className="card desk-card say-other">
          <h2>어디에 적을까요?</h2>
          <p className="field-hint">발주·재고·근무·매출로 나누지 못한 말이에요. 켠 것만 내 일정에 적어요.</p>
          {other.map((o) => (
            <div key={o.id} className="say-todo">
              <p>“{o.text}”</p>
              <label className="team-check"><input type="checkbox" checked={o.on} onChange={(e) => putOther(o.id, { on: e.target.checked })} />내 일정에 적기</label>
              {o.on && (
                <div className="say-fields two">
                  <Field label="내용" value={o.title} maxLength={40} onChange={(e) => putOther(o.id, { title: e.target.value })} />
                  <Field label="날짜" type="date" value={o.day} min={addDays(today, -366)} max={addDays(today, 730)} onChange={(e) => putOther(o.id, { day: e.target.value })} />
                </div>
              )}
            </div>
          ))}
        </section>
      )}
    </OwnerPage>
  )
}
