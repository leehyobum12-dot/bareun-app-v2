// 챙길 날짜: 위생교육, 건강진단, 인증처럼 놓치면 곤란한 날
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { addDays, todayKst } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import DateList from '../components/DateList'
import { DeskApi } from '../api/desk.api'
import { useDeskSave } from '../hooks/useDesk'
import { EVERY, KINDS } from '../lib/ownerDates'
import './owner.css'
import './supply.css'
import './desk.css'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

const start = (kind, today) => ({ id: newId(), kind: kind.key, title: kind.title, due: kind.due?.(today) ?? '', every: kind.every })

/** date가 있으면 고치기 */
export function OwnerDateForm({ store, date, onBack }) {
  const confirm = useConfirm()
  const today = todayKst()
  const { busy, save } = useDeskSave(store.id)
  const [form, setForm] = useState(() => date ?? start(KINDS[0], today))
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const kind = KINDS.find((k) => k.key === form.kind)
  const submit = async (e) => {
    e.preventDefault()
    if (await save(() => DeskApi.saveDate(store.id, form), '챙길 날짜를 적어 뒀어요.')) onBack()
  }
  const remove = async () => {
    if (await confirm(`‘${date.title}’을(를) 지울까요?`, { danger: true, confirmLabel: '지우기' }) && await save(() => DeskApi.removeDate(date.id), '지웠어요.')) onBack()
  }
  return (
    <OwnerPage title={date ? '챙길 날짜 고치기' : '챙길 날짜 더하기'} onBack={onBack}>
      <form className="card desk-card" onSubmit={submit}>
        {!date && (
          <div className="desk-chips" role="group" aria-label="무엇을 챙길까요">
            {KINDS.map((k) => (
              <button key={k.key} type="button" className={`chip desk-chip ${form.kind === k.key ? 'on' : ''}`} aria-pressed={form.kind === k.key}
                onClick={() => setForm((f) => ({ ...start(k, today), id: f.id }))}>{k.title || '직접 적기'}</button>
            ))}
          </div>
        )}
        <p className="desk-preview"><span>{kind.hint}</span></p>
        <label><span className="label">이름</span>
          <input className="input" value={form.title} maxLength={30} placeholder="예) 소화기 점검" onChange={(e) => set({ title: e.target.value })} /></label>
        <label><span className="label">언제까지</span>
          <input type="date" className="input" value={form.due} min={addDays(today, -730)} max={addDays(today, 3650)} onChange={(e) => set({ due: e.target.value })} /></label>
        <label><span className="label">얼마나 자주</span>
          <select className="select" value={form.every ?? ''} onChange={(e) => set({ every: Number(e.target.value) || null })}>
            {EVERY.map(([months, name]) => <option key={name} value={months ?? ''}>{name}</option>)}
          </select></label>
        <p className="field-hint">30일 전, 7일 전, 그날에 앱의 알림 목록으로 알려 드려요.</p>
        <Button type="submit" size="lg" block disabled={busy || !form.title.trim() || !form.due}>{busy ? '저장 중…' : '저장하기'}</Button>
      </form>
      {date && <Button variant="danger-ghost" block disabled={busy} onClick={remove}><Icon name="trash" />지우기</Button>}
    </OwnerPage>
  )
}

export default function OwnerDates({ store, desk, onNew, onEdit, onBack }) {
  return (
    <OwnerPage title="챙길 날짜" onBack={onBack}>
      {desk.dates.length > 0
        ? <section className="card desk-card"><DateList storeId={store.id} dates={desk.dates} onEdit={onEdit} /></section>
        : (
          <section className="card desk-card">
            <h2>놓치기 쉬운 날을 적어 두세요</h2>
            <p className="field-hint">위생교육, 직원 건강진단, 인증 기간을 적으면 미리 알려 드려요. 사장님만 볼 수 있어요.</p>
          </section>
        )}
      <Button size="lg" block onClick={onNew}><Icon name="plus" />날짜 더하기</Button>
    </OwnerPage>
  )
}
