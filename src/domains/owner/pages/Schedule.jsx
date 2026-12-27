// 사장님 개인 일정. 직원 근태(Attendance.jsx)와 따로 둔다
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { dayText, todayKst } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import MonthCalendar from '../components/MonthCalendar'
import { TeamApi } from '../api/team.api'
import { useTeamSave } from '../hooks/useTeam'
import { WEEKDAYS, weekday } from '../lib/calendar'
import './owner.css'
import './supply.css'
import './desk.css'
import './team.css'

const BLANK = { title: '', at: '' }

export default function Schedule({ store, calendar, desk, onDate }) {
  const confirm = useConfirm()
  const { busy, save } = useTeamSave(store.id)
  const today = todayKst()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [day, setDay] = useState(today)
  const [form, setForm] = useState(BLANK)
  const eventsOf = (d) => calendar.events.filter((e) => e.day === d)
  const datesOf = (d) => desk.dates.filter((x) => x.due === d)
  const marksOf = (d) => [...datesOf(d).map((x) => ({ tone: 'due', text: x.title })), ...eventsOf(d).map((e) => ({ tone: 'mine', text: e.title }))]
  const onMonth = (next) => { setMonth(next); setDay(next === today.slice(0, 7) ? today : `${next}-01`); setForm(BLANK) }
  const submit = async (e) => {
    e.preventDefault()
    const entry = { id: form.id ?? newId(), day, at: form.at, title: form.title.trim() }
    // 저장이 끊겨 다시 눌러도 같은 번호를 쓴다
    setForm((f) => ({ ...f, id: entry.id }))
    if (await save(() => TeamApi.saveEvent(store.id, entry), '일정을 적었어요.')) setForm(BLANK)
  }
  const remove = async (event) => {
    if (await confirm(`‘${event.title}’ 일정을 지울까요?`, { danger: true, confirmLabel: '지우기' })) await save(() => TeamApi.removeEvent(event.id), '지웠어요.')
  }
  return (
    <OwnerPage title="내 일정" sub="사장님 개인 일정이에요. 직원 근태와 따로예요">
      <MonthCalendar month={month} onMonth={onMonth} selected={day} onSelect={setDay} today={today} marksOf={marksOf} />
      <section className="card desk-card">
        <h2>{dayText(day)} ({WEEKDAYS[weekday(day)]})</h2>
        {marksOf(day).length === 0 && <p className="field-hint">적어 둔 일정이 없어요.</p>}
        <ul className="team-list">
          {datesOf(day).map((x) => (
            <li key={x.id}>
              <span><strong>{x.title}</strong><small>챙길 날짜</small></span>
              <Button size="sm" variant="soft" onClick={() => onDate(x.id)}>보기</Button>
            </li>
          ))}
          {eventsOf(day).map((event) => (
            <li key={event.id}>
              <span><strong>{event.title}</strong><small>{event.at ?? '하루 중 언제든'}</small></span>
              <button type="button" disabled={busy} aria-label={`${event.title} 일정 지우기`} onClick={() => remove(event)}><Icon name="trash" size={18} /></button>
            </li>
          ))}
        </ul>
        <form className="team-form" onSubmit={submit}>
          <label><span className="label">할 일</span>
            <input className="input" value={form.title} maxLength={40} placeholder="예) 세무 상담" onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label><span className="label">시간 (선택)</span>
            <input type="time" className="input" value={form.at} onChange={(e) => setForm({ ...form, at: e.target.value })} /></label>
          <Button type="submit" block disabled={busy || !form.title.trim()}>{busy ? '저장 중…' : '일정 적기'}</Button>
        </form>
      </section>
    </OwnerPage>
  )
}
