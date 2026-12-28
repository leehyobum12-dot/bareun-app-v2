// 사장님의 행사 올리기: 종류, 메뉴, 값, 때, 끝나는 날을 칸으로 받고 손님에게 보일 줄을 바로 보여 준다
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { addDays, todayKst } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import { DAYS_LABEL, eventLine } from '@/shared/utils/storeEvent'
import { DeskApi } from '../api/desk.api'
import { useDeskSave } from '../hooks/useDesk'

const KINDS = [['price', '값 내림'], ['extra', '하나 더'], ['new', '새 메뉴']]
const empty = () => ({ id: newId(), kind: 'price', menu: '', regular: '', price: '', extra: '', days: 'all', from: '', to: '', until: addDays(todayKst(), 14), note: '' })
const won = (text) => (text === '' ? null : Number(text))

function toEvent({ kind, menu, regular, price, extra, days, from, to, until, note }) {
  return {
    kind, menu: menu.trim(), days, until, note: note.trim() || null,
    regular: kind === 'price' ? won(regular) : null,
    price: kind === 'extra' ? null : won(price),
    extra: kind === 'extra' ? extra.trim() : null,
    from: from || null, to: to || null,
  }
}

/** 아직 못 올리는 까닭. 올릴 수 있으면 null */
function missing(e, today) {
  if (!e.menu) return '메뉴 이름을 적어 주세요.'
  if (e.kind === 'price' && (!e.regular || !e.price)) return '평소 값과 행사 값을 적어 주세요.'
  if (e.kind === 'price' && e.price >= e.regular) return '행사 값은 평소 값보다 낮아야 해요.'
  if ([e.regular, e.price].some((n) => n != null && (!Number.isInteger(n) || n < 100 || n > 1000000))) return '값은 100원에서 100만원까지 숫자로 적어 주세요.'
  if (e.kind === 'extra' && !e.extra) return '더 드리는 것을 적어 주세요.'
  if (Boolean(e.from) !== Boolean(e.to) || (e.from && e.from >= e.to)) return '시작과 끝 시간을 확인해 주세요.'
  if (!e.until || e.until < today || e.until > addDays(today, 60)) return '끝나는 날은 오늘부터 60일 안에서 골라 주세요.'
  return null
}

function Chips({ label, options, value, onChange }) {
  return (
    <div className="desk-chips" role="group" aria-label={label}>
      {options.map(([key, name]) => (
        <button key={key} type="button" className={`chip desk-chip ${value === key ? 'on' : ''}`} aria-pressed={value === key} onClick={() => onChange(key)}>{name}</button>
      ))}
    </div>
  )
}

export default function EventSection({ store }) {
  const today = todayKst()
  const confirm = useConfirm()
  const { busy, save } = useDeskSave(store.id)
  // 열쇠가 ['owner', 'desk', 가게]로 시작해서 저장하면 함께 새로 받는다
  const { data = [] } = useQuery({ queryKey: ['owner', 'desk', store.id, 'events'], queryFn: () => DeskApi.getEvents(store.id) })
  const [form, setForm] = useState(empty)
  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) })
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const event = toEvent(form)
  const why = missing(event, today)
  const submit = async (e) => {
    e.preventDefault()
    if (await save(() => DeskApi.addEvent(form.id, store.id, event), '행사를 올렸어요.')) setForm(empty())
  }
  const remove = async (item) => (await confirm('이 행사를 지울까요?\n\n지우면 되돌릴 수 없어요.', { danger: true, confirmLabel: '지우기' })) && save(() => DeskApi.removeEvent(item.id), '행사를 지웠어요.')
  return (
    <>
      <form className="card desk-card" onSubmit={submit}>
        <h2>행사</h2>
        <p className="field-hint">가게 상세와, 이 가게를 저장한 손님의 목록에 보여요. 쿠폰을 따로 받지 않고 화면을 보여 주면 되는 방식이에요.</p>
        <Chips label="행사 종류" options={KINDS} value={form.kind} onChange={set('kind')} />
        <label><span className="label">메뉴</span><input className="input" maxLength={30} placeholder="예) 갈치조림" {...field('menu')} /></label>
        {form.kind === 'extra'
          ? <label><span className="label">더 드리는 것</span><input className="input" maxLength={30} placeholder="예) 공깃밥 한 개" {...field('extra')} /></label>
          : (
            <div className="desk-days">
              {form.kind === 'price' && <label><span className="label">평소 값 (원)</span><input className="input" type="number" inputMode="numeric" min="100" max="1000000" {...field('regular')} /></label>}
              <label><span className="label">{form.kind === 'price' ? '행사 값 (원)' : '값 (원, 선택)'}</span><input className="input" type="number" inputMode="numeric" min="100" max="1000000" {...field('price')} /></label>
            </div>
          )}
        <Chips label="요일" options={Object.entries(DAYS_LABEL)} value={form.days} onChange={set('days')} />
        <div className="desk-days">
          <label><span className="label">시작 시간 (선택)</span><input className="input" type="time" {...field('from')} /></label>
          <label><span className="label">끝 시간 (선택)</span><input className="input" type="time" {...field('to')} /></label>
        </div>
        <label><span className="label">끝나는 날</span><input className="input" type="date" min={today} max={addDays(today, 60)} {...field('until')} /></label>
        <label><span className="label">조건 (선택)</span><input className="input" maxLength={60} placeholder="예) 포장은 빼요" {...field('note')} /></label>
        {!why && (
          <div className="desk-preview">
            <small>손님 목록에 이렇게 보여요</small>
            <strong>{eventLine(event)}</strong>
          </div>
        )}
        {why && form.menu && <p className="field-hint" role="status">{why}</p>}
        <Button type="submit" block disabled={busy || Boolean(why)}>{busy ? '올리는 중…' : '행사 올리기'}</Button>
      </form>
      {data.length > 0 && (
        <section className="card desk-card">
          <h2>올린 행사</h2>
          <ul className="desk-news">
            {data.map((item) => (
              <li key={item.id}>
                <div><p>{eventLine(item)}</p>{item.note && <small>{item.note}</small>}
                  {item.hidden && <small className="desk-hidden">관리자가 숨겨서 손님에게 보이지 않아요. 궁금한 점은 문의로 알려 주세요.</small>}</div>
                <button type="button" disabled={busy} onClick={() => remove(item)} aria-label={`행사 지우기: ${item.menu}`}><Icon name="trash" /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
