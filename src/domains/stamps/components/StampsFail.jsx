// 저장과 기록을 불러오지 못했을 때
import { tr } from '@/core/i18n'

export default function StampsFail({ onRetry }) {
  return (
    <p className="st-fail">{tr('저장과 기록을 불러오지 못했어요.')}<button type="button" onClick={() => onRetry()}>{tr('다시 시도')}</button></p>
  )
}
