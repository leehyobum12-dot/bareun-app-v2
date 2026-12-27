// 한 달 달력. 날짜를 누르면 아래에서 그날을 적는다
import { dayText, dayWithYear } from '@/shared/utils/day'
import { shiftMonth } from '../lib/team'
import { monthCells, WEEKDAYS, weekday } from '../lib/calendar'

/** marksOf(day): [{ text, tone }]. 칸에는 세 개까지 보이고 나머지는 개수로 보인다 */
export default function MonthCalendar({ month, onMonth, selected, onSelect, today, marksOf }) {
  return (
    <section className="card cal">
      <div className="team-month" role="group" aria-label="달 고르기">
        <button type="button" onClick={() => onMonth(shiftMonth(month, -1))} aria-label="이전 달">‹</button>
        <strong>{dayWithYear(month)}</strong>
        <button type="button" onClick={() => onMonth(shiftMonth(month, 1))} aria-label="다음 달">›</button>
      </div>
      <div className="cal-grid">
        {WEEKDAYS.map((name) => <span key={name} className="cal-week" aria-hidden="true">{name}</span>)}
        {monthCells(month).map((day, i) => {
          if (!day) return <span key={i} />
          const marks = marksOf(day)
          return (
            <button key={day} type="button" className={`cal-day ${weekday(day) === 0 ? 'sun' : ''} ${day === today ? 'today' : ''}`}
              aria-pressed={day === selected} onClick={() => onSelect(day)}
              aria-label={[dayText(day), ...marks.map((m) => m.text)].join(', ')}>
              <b>{Number(day.slice(8))}</b>
              {marks.slice(0, 3).map((m, n) => <i key={n} className={`cal-mark ${m.tone}`}>{m.text}</i>)}
              {marks.length > 3 && <em>+{marks.length - 3}</em>}
            </button>
          )
        })}
      </div>
    </section>
  )
}
