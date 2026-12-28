// domains/restaurant/components/VisitorLine.jsx — 목록 카드의 '최근 3달 회원 ○명이 다녀갔어요'
import Icon from '@/shared/ui/Icon'
import { tr } from '@/core/i18n'

/** people: 최근 3달 동안 다녀간 회원 수. 세 명이 안 되면 줄을 만들지 않는다 */
export default function VisitorLine({ people, className }) {
  if (!(people >= 3)) return null
  return <p className={className}><Icon name="users" size={14} />{tr('최근 3달 회원 {people}명이 다녀갔어요', { people })}</p>
}
