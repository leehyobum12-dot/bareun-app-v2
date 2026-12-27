// 직원 근태 달력. 사장님 개인 일정은 여기에 섞지 않는다(Schedule.jsx)
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { dayText, todayKst } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import MonthCalendar from '../components/MonthCalendar'
import { TeamApi } from '../api/team.api'
import { useTeamSave } from '../hooks/useTeam'
import { dayPeople, markName, MARKS, monthCounts, WEEKDAYS, weekday } from '../lib/calendar'
import './owner.css'
import './supply.css'
import './desk.css'
import './team.css'

const SHORT = [['worked', '근무'], ['work', '예정'], ['off', '휴일'], ['leave', '휴가'], ['sick', '병가'], ['absent', '결근']]

/** 그날 한 사람. 근무 시간을 적거나 휴일·휴가·병가·결근을 누른다 */
function DayRow({ store, row, day, past }) {
  const { busy, save } = useTeamSave(store.id)
  const { person, shifts, mark } = row
  const [time, setTime] = useState(null)
  const [shiftId, setShiftId] = useState(newId) // 저장이 끊겨 다시 눌러도 두 번 쌓이지 않는다
  const set = (kind) => save(() => TeamApi.saveMark({ staff: person.id, day, kind }), kind ? `${markName[kind]}로 적었어요.` : '표시를 지웠어요.')
  const addShift = async (values) => {
    const ok = await save(() => TeamApi.saveShift({ id: shiftId, staff: person.id, day, start: values.start, end: values.end, rest: person.rest ?? 0 }), '근무를 적었어요.')
    if (!ok) return
    setTime(null)
    setShiftId(newId())
    if (mark) await set('')
  }
  const press = (kind) => {
    if (kind !== 'worked') return set(mark === kind ? '' : kind)
    if (person.start && person.end) return addShift(person)
    return setTime({ start: person.start ?? '', end: person.end ?? '' })
  }
  const choices = [...(past ? [['worked', '근무']] : []), ...MARKS.filter(([kind]) => !past || kind !== 'work')]
  return (
    <li className="cal-person">
      <p><strong>{person.name}</strong> <small>{person.role}</small></p>
      {shifts.map((s) => (
        <p key={s.id} className="cal-shift">
          <span>근무 {s.start}~{s.end}</span>
          <button type="button" disabled={busy} aria-label={`${person.name} ${s.start} 근무 지우기`} onClick={() => save(() => TeamApi.removeShift(s.id), '지웠어요.')}><Icon name="trash" size={18} /></button>
        </p>
      ))}
      <div className="desk-chips" role="group" aria-label={`${person.name} 근태`}>
        {choices.map(([kind, name]) => {
          const on = kind === 'worked' ? shifts.length > 0 : mark === kind
          return (
            <button key={kind} type="button" className={`chip desk-chip ${on ? 'on' : ''}`} aria-pressed={on}
              disabled={busy || (kind === 'worked' && on)} onClick={() => press(kind)}>{name}</button>
          )
        })}
      </div>
      {time && (
        <form className="cal-time" onSubmit={(e) => { e.preventDefault(); addShift(time) }}>
          <label><span className="label">시작</span><input type="time" className="input" value={time.start} onChange={(e) => setTime({ ...time, start: e.target.value })} /></label>
          <label><span className="label">끝</span><input type="time" className="input" value={time.end} onChange={(e) => setTime({ ...time, end: e.target.value })} /></label>
          <Button type="submit" size="sm" disabled={busy || !time.start || !time.end}>적기</Button>
        </form>
      )}
    </li>
  )
}

export default function Attendance({ store, team, calendar, onNew }) {
  const today = todayKst()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [day, setDay] = useState(today)
  const [who, setWho] = useState(null)
  const staff = who ? team.staff.filter((p) => p.id === who) : team.staff
  const rowsOf = (d) => dayPeople(d, staff, team.shifts, calendar.marks)
  // 모두 볼 때는 칸이 좁아 이름 대신 사람 수를 보인다. 누가 그런지는 날짜를 누르면 아래에 나온다
  const marksOf = (d) => {
    const kinds = rowsOf(d).flatMap(({ shifts, mark }) => mark ?? (shifts.length ? 'worked' : []))
    return SHORT.flatMap(([kind, label]) => {
      const n = kinds.filter((k) => k === kind).length
      return n ? [{ tone: kind, text: who ? label : `${label}${n}` }] : []
    })
  }
  const count = monthCounts(month, team.shifts, calendar.marks, who)
  const onMonth = (next) => { setMonth(next); setDay(next === today.slice(0, 7) ? today : `${next}-01`) }
  return (
    <OwnerPage title="근태 달력" sub="직원의 근무, 휴일, 휴가, 병가">
      {team.staff.length === 0 ? (
        <section className="card desk-card">
          <h2>직원을 먼저 더해 주세요</h2>
          <Button onClick={onNew}>직원 더하기</Button>
        </section>
      ) : (
        <>
          <div className="desk-chips" role="group" aria-label="직원 고르기">
            {[{ id: null, name: '모두' }, ...team.staff].map((p) => (
              <button key={p.id ?? 'all'} type="button" className={`chip desk-chip ${who === p.id ? 'on' : ''}`} aria-pressed={who === p.id} onClick={() => setWho(p.id)}>{p.name}</button>
            ))}
          </div>
          <MonthCalendar month={month} onMonth={onMonth} selected={day} onSelect={setDay} today={today} marksOf={marksOf} />
          <p className="field-hint">{who ? '이 달' : '이 달 모두 더해서'} 근무 {count.worked}일, 휴일 {count.off}일, 휴가 {count.leave}일, 병가 {count.sick}일, 결근 {count.absent}일</p>
          <section className="card desk-card">
            <h2>{dayText(day)} ({WEEKDAYS[weekday(day)]})</h2>
            <ul className="cal-people">
              {rowsOf(day).map((row) => <DayRow key={`${row.person.id} ${day}`} store={store} row={row} day={day} past={day <= today} />)}
            </ul>
          </section>
          <p className="field-hint">병가는 ‘병가’라고만 적어요. 병명이나 까닭은 적지 않아요. 휴가 수당은 급여 셈에 넣지 않아요.</p>
        </>
      )}
    </OwnerPage>
  )
}
