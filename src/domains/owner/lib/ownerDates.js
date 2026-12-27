// 챙길 날짜. 화면이 없는 순수 함수만 둔다. { id, kind, title, due: '2026-12-31', every: 12 }
import { dayText, daysBetween } from '../../../shared/utils/day.js'

export const KINDS = [
  { key: 'hygiene', title: '위생교육', every: 12, hint: '음식점은 해마다 3시간을 받아야 해요. 안 받으면 과태료가 최대 100만 원이에요.', due: (today) => `${today.slice(0, 4)}-12-31` },
  { key: 'health', title: '건강진단', every: 12, hint: '음식을 만지는 사람은 1년마다 받아요. 결과서에 적힌 끝나는 날을 적어 주세요. 이름 대신 ‘직원 1’처럼 적으면 돼요.' },
  { key: 'cert', title: '인증 다시 받기', every: null, hint: '받은 인증서에 적힌 끝나는 날을 적어 주세요. 인증이 끝나면 앱에서도 안 보이게 돼요.' },
  { key: 'etc', title: '', every: null, hint: '소화기 점검, 정수기 필터, 임대차 계약처럼 잊기 쉬운 것을 적어 두세요.' },
]
export const EVERY = [[null, '한 번만'], [1, '매달'], [3, '3달마다'], [6, '6달마다'], [12, '해마다'], [24, '2년마다']]
export const SOON = 30

export function leftText(due, today) {
  const left = daysBetween(today, due)
  if (left < 0) return `${-left}일 지났어요`
  return left === 0 ? '오늘' : `${left}일 남음`
}
/** 급한 정도에 따른 색 */
export const toneOf = (due, today) => {
  const left = daysBetween(today, due)
  return left <= 7 ? 'up' : left <= SOON ? '' : 'calm'
}
export const dueText = (due) => dayText(due, { year: 'numeric', month: 'long', day: 'numeric' })
export const soonDates = (dates, today) => dates.filter((d) => daysBetween(today, d.due) <= SOON)

/** 지났거나 7일 안에 챙길 날짜 */
export const urgentDates = (dates, today) => dates.filter((d) => daysBetween(today, d.due) <= 7)
