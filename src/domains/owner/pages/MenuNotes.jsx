// 메뉴 노트: 재료와 양을 적으면 발주 가격으로 한 그릇 재료비를 셈한다
import { useEffect, useRef, useState } from 'react'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import { DeskApi } from '../api/desk.api'
import { useDeskSave } from '../hooks/useDesk'
import { menuDraft } from '../lib/drafts'
import { MEASURES, costOf, itemCost, livePrice, packOf, priceFor, withLivePrices } from '../lib/menuCost'
import { won } from '../lib/supply'
import './owner.css'
import './supply.css'
import './desk.css'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

const digits = (text, max = 8) => text.replace(/\D/g, '').slice(0, max)
/** 소수 둘째 자리까지. DB가 받는 모양과 같다 */
const decimal = (text) => text.replace(/[^\d.]/g, '').match(/^\d{0,7}(\.\d{0,2})?/)[0]
const comma = (text) => text && Number(text).toLocaleString('ko-KR')
const percent = (cost, price) => Math.round((cost / price) * 100)
const same = (a, b) => a.name.replace(/\s/g, '') === b.name.replace(/\s/g, '') && a.unit === b.unit

/** 화면의 글자를 셈할 수 있는 값으로 */
const parse = (form) => ({
  id: form.id,
  name: form.name.trim(),
  price: Number(form.price) || null,
  servings: Math.max(1, Number(form.servings) || 1),
  extra: Number(form.extra) || 0,
  memo: form.memo.trim(),
  items: form.items.map((i) => ({ name: i.name, unit: i.unit, measure: i.measure, price: Number(i.price) || null, size: Number(i.size) || 1, use: Number(i.use) || 0 })),
})
const toForm = (note) => ({
  id: note.id, name: note.name, memo: note.memo,
  price: note.price ? String(note.price) : '', servings: String(note.servings), extra: note.extra ? String(note.extra) : '',
  items: note.items.map((i) => ({ ...i, price: i.price ? String(i.price) : '', size: String(i.size), use: i.use ? String(i.use) : '' })),
})
const blank = () => ({ id: newId(), name: '', price: '', servings: '1', extra: '', memo: '', items: [] })

function Ingredient({ item, bought, onChange, onRemove }) {
  const live = livePrice(item, bought)
  const cost = itemCost({ price: live ?? Number(item.price), size: Number(item.size), use: Number(item.use) })
  return (
    <li className="card menu-item">
      <div className="menu-item-top">
        <strong>{item.name}</strong>
        <b>{cost > 0 ? won(cost) : ''}</b>
        <button type="button" onClick={onRemove} aria-label={`${item.name} 빼기`}><Icon name="close" size={18} /></button>
      </div>
      <label className="menu-use"><span>쓰는 양</span>
        <input value={item.use} inputMode="decimal" placeholder="0" aria-label={`${item.name} 쓰는 양 (${item.measure})`} onChange={(e) => onChange({ use: decimal(e.target.value) })} />
        <span>{item.measure}</span></label>
      <div className="menu-buy">
        <span>산 가격</span>
        <input value={item.size} inputMode="decimal" aria-label={`${item.name} 산 양 (${item.measure})`} onFocus={(e) => e.target.select()} onChange={(e) => onChange({ size: decimal(e.target.value) })} />
        <span>{item.measure}에</span>
        {live
          ? <b>{won(live)}</b>
          : <><input className="wide" value={comma(item.price)} inputMode="numeric" placeholder="가격" aria-label={`${item.name} 산 가격`} onChange={(e) => onChange({ price: digits(e.target.value) })} /><span>원</span></>}
      </div>
      {live && <p className="field-hint">최근 발주 가격 ({item.unit}). 발주를 새로 적으면 따라 바뀌어요.</p>}
    </li>
  )
}

function AddIngredient({ items, bought, onAdd }) {
  const [name, setName] = useState('')
  const [measure, setMeasure] = useState('g')
  const [error, setError] = useState('')
  const put = (item) => {
    if (items.some((i) => same(i, item))) return setError('이미 위에 있는 재료예요.')
    onAdd(item)
    setName('')
    setError('')
  }
  const word = name.replace(/\s/g, '')
  const shown = bought.filter((b) => b.name.replace(/\s/g, '').includes(word) && !items.some((i) => same(i, b))).slice(0, 12)
  return (
    <section className="card sup-add">
      <h2>재료 더하기</h2>
      {shown.length > 0 && (
        <>
          <p className="field-hint">발주한 품목을 누르면 가격이 함께 들어가요.</p>
          <div className="ow-tag-grid">
            {shown.map((b) => (
              <button key={b.key} type="button" className="chip sup-chip"
                onClick={() => { const pack = packOf(b.unit); put({ name: b.name, unit: b.unit, measure: pack.measure, size: String(pack.size), price: b.last ? String(b.last.price) : '', use: '' }) }}>
                {b.name} <small>{b.unit}</small>
              </button>
            ))}
          </div>
        </>
      )}
      <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return setError('재료 이름을 적어 주세요.'); put({ name: name.trim(), unit: '', measure, size: measure === '개' ? '1' : '1000', price: '', use: '' }) }}>
        <div className="menu-add-row">
          <label><span className="label">재료 이름</span>
            <input className="input" value={name} maxLength={30} placeholder="예) 전복" onChange={(e) => { setName(e.target.value); setError('') }} /></label>
          <label><span className="label">재는 단위</span>
            <select className="select" value={measure} onChange={(e) => setMeasure(e.target.value)}>{MEASURES.map((m) => <option key={m}>{m}</option>)}</select></label>
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <Button type="submit" variant="soft" block><Icon name="plus" />더하기</Button>
      </form>
    </section>
  )
}

/** note가 있으면 고치기 */
export function MenuNoteForm({ store, note, bought, onBack, onUse }) {
  const confirm = useConfirm()
  const { busy, save } = useDeskSave(store.id)
  const [form, setForm] = useState(() => (note ? toForm(note) : menuDraft.get(store.id)?.form ?? blank()))
  const [changed, setChanged] = useState(() => !note && Boolean(menuDraft.get(store.id)))
  const saved = useRef(false)
  useEffect(() => {
    if (changed && !note && !saved.current) menuDraft.set({ storeId: store.id, form })
  }, [changed, form, note, store.id])
  const change = (patch) => { setChanged(true); setForm((f) => ({ ...f, ...patch })) }
  const setItem = (index, patch) => { setChanged(true); setForm((f) => ({ ...f, items: f.items.map((i, j) => (j === index ? { ...i, ...patch } : i)) })) }

  const values = withLivePrices(parse(form), bought)
  const { cost, unknown } = costOf(values)
  const { price } = values

  const submit = async () => {
    saved.current = true
    if (await save(() => DeskApi.saveMenu(store.id, values), '메뉴를 저장했어요.')) {
      if (!note) menuDraft.clear()
      onBack()
    } else saved.current = false
  }
  const remove = async () => {
    if (await confirm(`‘${note.name}’을(를) 지울까요?\n\n지우면 되돌릴 수 없어요.`, { danger: true, confirmLabel: '지우기' }) && await save(() => DeskApi.removeMenu(note.id), '메뉴를 지웠어요.')) onBack()
  }
  const reset = async () => {
    if (!(await confirm('적던 내용을 지우고 처음부터 다시 적을까요?', { danger: true, confirmLabel: '다시 적기' }))) return
    menuDraft.clear()
    setChanged(false)
    setForm(blank())
  }

  const foot = (
    <>
      <p>
        <span>한 그릇 재료비{price && cost > 0 ? `, 판매가의 ${percent(cost, price)}%` : ''}</span>
        <strong>{won(cost)}</strong>
      </p>
      <Button size="lg" block onClick={submit} disabled={busy || !values.name}>{busy ? '저장 중…' : '메뉴 저장'}</Button>
    </>
  )
  return (
    <OwnerPage title={note ? '메뉴 고치기' : '새 메뉴 적기'} onBack={onBack} foot={foot} className="menu-main">
      <section className="card desk-card">
        <label><span className="label">메뉴 이름</span>
          <input className="input" value={form.name} maxLength={30} placeholder="예) 전복 해물 뚝배기" onChange={(e) => change({ name: e.target.value })} /></label>
        <div className="desk-days">
          <label><span className="label">팔 가격 (선택)</span>
            <input className="input" value={comma(form.price)} inputMode="numeric" placeholder="예) 12,000" onChange={(e) => change({ price: digits(e.target.value, 7) })} /></label>
          <label><span className="label">몇 그릇 분량</span>
            <input className="input" value={form.servings} inputMode="numeric" onFocus={(e) => e.target.select()} onChange={(e) => change({ servings: digits(e.target.value, 3) })} /></label>
        </div>
        <p className="field-hint">한 솥을 끓인다면 한 솥에 드는 재료와 나오는 그릇 수를 적어 주세요.</p>
      </section>

      {form.items.length > 0 && (
        <ul className="sup-lines">
          {form.items.map((item, i) => (
            <Ingredient key={`${item.name}|${item.unit}`} item={item} bought={bought} onChange={(patch) => setItem(i, patch)}
              onRemove={() => change({ items: form.items.filter((_, j) => j !== i) })} />
          ))}
        </ul>
      )}
      {form.items.length < 40 && <AddIngredient items={form.items} bought={bought} onAdd={(item) => change({ items: [...form.items, item] })} />}

      <section className="card desk-card">
        <label><span className="label">양념과 포장처럼 재기 어려운 것 (한 그릇에)</span>
          <input className="input" value={comma(form.extra)} inputMode="numeric" placeholder="예) 300" onChange={(e) => change({ extra: digits(e.target.value, 6) })} /></label>
        <label><span className="label">메모</span>
          <textarea className="textarea" rows={3} maxLength={500} value={form.memo} placeholder="예) 육수는 전날 끓이기. 덜 짜게 하려면 다시마를 늘리기" onChange={(e) => change({ memo: e.target.value })} /></label>
      </section>

      {cost > 0 && (
        <section className="card desk-card" aria-label="가격 정하기">
          <h2>얼마에 팔면 좋을까요?</h2>
          {price && (
            <p className={`desk-preview ${price <= cost ? 'bad' : ''}`}>
              <strong>{price > cost ? `한 그릇에 ${won(price - cost)}이 남아요` : '재료비가 판매가보다 비싸요'}</strong>
              {price > cost && <span>여기서 인건비, 임대료, 수수료가 더 나가요.</span>}
            </p>
          )}
          <ul className="menu-rates">
            {[0.3, 0.35, 0.4].map((rate) => {
              const at = priceFor(cost, rate)
              return <li key={rate}><button type="button" onClick={() => change({ price: String(at) })}><small>재료비 {rate * 100}%</small><b>{won(at)}</b></button></li>
            })}
          </ul>
          {unknown > 0 && <p className="field-error">가격을 모르는 재료 {unknown}개는 빠져 있어요.</p>}
          <p className="field-hint">누르면 팔 가격에 들어가요. 적은 가격으로 낸 어림값이라 버리는 양은 빠져 있어요.</p>
        </section>
      )}
      {note && <Button variant="soft" block onClick={() => onUse(note.name)}><Icon name="store" />손님에게 보이는 대표 메뉴로 정하기</Button>}
      {note
        ? <Button variant="danger-ghost" block disabled={busy} onClick={remove}><Icon name="trash" />이 메뉴 지우기</Button>
        : changed && <Button variant="ghost" block disabled={busy} onClick={reset}>처음부터 다시 적기</Button>}
      <p className="field-hint">메뉴 노트는 사장님만 볼 수 있어요.</p>
    </OwnerPage>
  )
}

export default function MenuNotes({ store, desk, bought, onNew, onEdit }) {
  const drafting = Boolean(menuDraft.get(store.id))
  return (
    <OwnerPage title="메뉴 노트" action={desk.menus.length > 0 && <Button size="sm" onClick={onNew}><Icon name="plus" size={18} />{drafting ? '적던 메뉴 이어서 적기' : '새 메뉴 적기'}</Button>}>
      {!desk.menus.length ? (
        <EmptyState title="메뉴의 재료비를 셈해 보세요" description="재료와 쓰는 양을 적으면 발주한 가격으로 한 그릇 재료비와 알맞은 가격을 알려 드려요." actionLabel={drafting ? '적던 메뉴 이어서 적기' : '새 메뉴 적기'} onAction={onNew} />
      ) : (
        <>
          <ul className="sup-rows">
            {desk.menus.map((m) => {
              const { cost } = costOf(withLivePrices(m, bought))
              const change = cost - costOf(m).cost // 저장한 뒤 재료값이 달라진 만큼
              return (
                <li key={m.id}>
                  <button className="sup-row" onClick={() => onEdit(m.id)}>
                    <span><strong>{m.name}</strong>
                      <em>한 그릇 재료비 {won(cost)}{m.price ? `, 판매가 ${won(m.price)}` : ''}</em>
                      {Math.abs(change) >= 50 && <em className={`sup-tag ${change > 0 ? 'up' : 'down'}`}>재료값이 {won(Math.abs(change))} {change > 0 ? '올랐어요' : '내렸어요'}</em>}</span>
                    {m.price && cost > 0 ? <b>{percent(cost, m.price)}%</b> : null}
                    <Icon name="chevron-right" />
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="field-hint">%는 판매가에서 재료비가 차지하는 비율이에요.</p>
        </>
      )}
    </OwnerPage>
  )
}
