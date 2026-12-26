// 날짜만 다루는 도구. 날짜는 늘 '2026-12-23' 모양의 한국 날짜다
import { isTranslated, locale } from '../../core/i18n/index.js'

const DAY = 86400_000

export const todayKst = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
const toTime = (day) => Date.parse(`${day}T00:00:00Z`)
export const daysBetween = (from, to) => Math.round((toTime(to) - toTime(from)) / DAY)
export const addDays = (day, n) => new Date(toTime(day) + n * DAY).toISOString().slice(0, 10)
export const dayText = (day, options = { month: 'long', day: 'numeric' }) =>
  new Date(toTime(day)).toLocaleDateString(locale(), { ...options, timeZone: 'UTC' })

/** '2026-12-20'을 '12월 20일'로, '2026-12'를 '12월'로. 올해가 아니면 연도를 붙인다 */
export function dayWithYear(date, year = new Date().getFullYear()) {
  const [y, m, d] = date.split('-').map(Number)
  if (isTranslated()) {
    return new Date(Date.UTC(y, m - 1, d || 1)).toLocaleDateString(locale(), { timeZone: 'UTC', month: 'long', ...(d && { day: 'numeric' }), ...(y !== year && { year: 'numeric' }) })
  }
  return `${y === year ? '' : `${y}년 `}${m}월${d ? ` ${d}일` : ''}`
}
