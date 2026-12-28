// 친구와 채팅에서 함께 쓰는 것
import { locale } from '../../../core/i18n/index.js'

export const TEXT_MAX = 500
export const PAGE = 100 // friend_chat이 한 번에 주는 개수

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
export const isId = (id) => UUID.test(id ?? '')
export const invitePath = (id) => `/friends/invite/${id}`

/** 신고하는 까닭. 관리자 화면도 같은 이름을 쓴다 */
export const REASONS = {
  abuse: '욕설이나 괴롭힘',
  sexual: '성적인 말이나 요구',
  money: '돈이나 인증 번호를 달라고 함',
  ad: '광고',
  child: '만 14세가 안 된 것 같아요',
  other: '그 밖의 문제',
}

/** 새로 받은 메시지를 가진 것에 더한다. 같은 것은 새것으로 바꾸고 보낸 순서로 놓는다 */
export function mergeMessages(old, fresh) {
  const all = new Map([...(old ?? []), ...fresh].map((m) => [m.id, m]))
  return [...all.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
}

export const dayOf = (at) => new Date(at).toLocaleDateString(locale(), { month: 'long', day: 'numeric', weekday: 'short' })
export const timeOf = (at) => new Date(at).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })
/** 목록에 적는 때. 오늘 것은 시각, 지난 것은 날짜 */
export const shortWhen = (at, now = new Date()) =>
  new Date(at).toDateString() === now.toDateString() ? timeOf(at) : new Date(at).toLocaleDateString(locale(), { month: 'long', day: 'numeric' })
