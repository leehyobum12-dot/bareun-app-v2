// 날짜만 다루는 도구. 날짜는 늘 '2026-12-23' 모양의 한국 날짜다
const DAY = 86400_000

export const todayKst = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
const toTime = (day) => Date.parse(`${day}T00:00:00Z`)
export const daysBetween = (from, to) => Math.round((toTime(to) - toTime(from)) / DAY)
export const addDays = (day, n) => new Date(toTime(day) + n * DAY).toISOString().slice(0, 10)
export const dayText = (day, options = { month: 'long', day: 'numeric' }) =>
  new Date(toTime(day)).toLocaleDateString('ko-KR', { ...options, timeZone: 'UTC' })
