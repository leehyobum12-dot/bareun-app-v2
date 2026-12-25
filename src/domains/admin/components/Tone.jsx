// 상태 표시. 색만으로 알리지 않고 아이콘과 글자를 함께 쓴다
import Icon from '@/shared/ui/Icon'

export const TONES = { good: ['check', '정상'], warn: ['alert', '확인 필요'], bad: ['alert', '문제 있음'], none: ['activity', '점검 전'] }

export default function Tone({ tone, children }) {
  return <span className={`status-tone ${tone}`}><Icon name={TONES[tone][0]} size={16} />{children ?? TONES[tone][1]}</span>
}
