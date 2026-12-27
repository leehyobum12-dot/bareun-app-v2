// 손님이 눌러서 알려 준 영업시간과 쉬는 날 (supabase/sql/hour_tips.sql)
import { locale, tr } from '../../../core/i18n/index.js'

export const OPEN_TIMES = ['07:00', '08:00', '09:00', '10:00', '11:00', '11:30', '12:00', '17:00']
export const CLOSE_TIMES = ['14:00', '15:00', '20:00', '20:30', '21:00', '21:30', '22:00', '24:00']
export const ALL_DAY = '00:00~24:00'
/** 고르는 화면은 월요일부터 늘어놓는다. 서버의 번호는 일요일이 0이다 */
export const WEEK = [1, 2, 3, 4, 5, 6, 0]

export const dayName = (day, style = 'long') => new Date(Date.UTC(2023, 0, 1 + day)).toLocaleDateString(locale(), { weekday: style, timeZone: 'UTC' })

export const formatHours = (value) => (value === ALL_DAY ? tr('24시간 영업') : value)
export const formatClosed = (value) => (value === 'none'
  ? tr('연중무휴')
  : tr('매주 {days}', { days: WEEK.filter((day) => value.includes(String(day))).map((day) => dayName(day)).join(', ') }))

/** 고른 요일을 서버가 받는 모양으로. 번호 순서로 잇는다 */
export const closedValue = (days) => [...days].sort().join('')

/**
 * 무엇을 보여 줄지. 두 사람이 같게 알려 준 값, 공공 자료, 한 사람이 알려 준 값 차례로 믿는다.
 * other는 공공 자료와 함께 적어 주는 '손님 한 분'의 값이다
 */
export function pickShown(publicText, guest) {
  if (guest && (guest.people > 1 || !publicText)) return { source: 'guest', value: guest.value, people: guest.people }
  if (publicText) return { source: 'public', other: guest?.value ?? null }
  return null
}
