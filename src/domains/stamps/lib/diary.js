// domains/stamps/lib/diary.js — 밥 일기의 달력 칸과 달 넘기기. 날짜는 '2026-12-26', 달은 '2026-12' 모양이다
import { tr } from '../../../core/i18n/index.js'
import { REGULAR } from './stamps.js'

export const MEMO_MAX = 100

/** 느낌. 열쇠는 supabase/sql/visit_diary.sql의 feeling 값과 같다 */
export const feelings = () => [['again', tr('또 갈래요')], ['fine', tr('괜찮았어요')], ['meh', tr('아쉬웠어요')]]

export const addMonths = (month, n) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)
}

/** 일요일부터 시작하는 달력 칸. 앞의 빈칸은 null, 나머지는 그날의 날짜 */
export function monthCells(month) {
  const [y, m] = month.split('-').map(Number)
  const blanks = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return [...Array(blanks).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]
}

/** 몇 번째 간 날인지 알리는 말 */
export const nthText = (nth) =>
  nth === 1 ? tr('처음 간 곳') : nth === REGULAR[0] ? tr('{n}번째 방문 · 단골 도장을 받았어요', { n: nth }) : tr('{n}번째 방문', { n: nth })
