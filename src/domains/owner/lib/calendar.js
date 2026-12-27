// 달력과 근태를 셈한다. 화면이 없는 순수 함수만 둔다
import { addDays } from '../../../shared/utils/day.js'

export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
export const weekday = (day) => new Date(`${day}T00:00:00Z`).getUTCDay()

/** '2026-12'의 달력 칸. 일요일부터 시작하고, 그 달이 아닌 칸은 null */
export function monthCells(month) {
  const first = `${month}-01`
  const cells = Array(weekday(first)).fill(null)
  for (let day = first; day.startsWith(month); day = addDays(day, 1)) cells.push(day)
  while (cells.length % 7) cells.push(null)
  return cells
}

/** 직원 근태 표시. work는 앞으로 일하기로 한 날이고, 실제로 일한 시간은 근무 기록에 있다 */
export const MARKS = [['work', '근무 예정'], ['off', '휴일'], ['leave', '휴가'], ['sick', '병가'], ['absent', '결근']]
export const markName = Object.fromEntries(MARKS)

/** 그날 직원마다 근무 기록과 표시. 그만둔 뒤의 날에는 기록이 있을 때만 넣는다 */
export function dayPeople(day, staff, shifts, marks) {
  return staff.map((person) => ({
    person,
    shifts: shifts.filter((s) => s.staff === person.id && s.day === day),
    mark: marks.find((m) => m.staff === person.id && m.day === day)?.kind ?? null,
  })).filter((row) => !row.person.leftOn || row.person.leftOn >= day || row.shifts.length || row.mark)
}

/** 한 달 동안 일한 날과 휴일, 휴가, 병가, 결근 날 수 */
export function monthCounts(month, shifts, marks, staffId) {
  const mine = (x) => x.day.startsWith(month) && (!staffId || x.staff === staffId)
  const count = { worked: new Set(shifts.filter(mine).map((s) => `${s.staff} ${s.day}`)).size, off: 0, leave: 0, sick: 0, absent: 0, work: 0 }
  for (const m of marks.filter(mine)) count[m.kind] += 1
  return count
}
