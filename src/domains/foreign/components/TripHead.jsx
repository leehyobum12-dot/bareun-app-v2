// domains/foreign/components/TripHead.jsx — 외국인 홈의 맨 위: 여행 전과 한국에서를 오가는 단추와 제목
import { rich, tr } from '@/core/i18n'
import './foreign.css'

export default function TripHead({ trip, onTrip }) {
  return (
    <div className="fr-head">
      <div className="fr-trip" role="group" aria-label={tr('지금 어디에 계세요?')}>
        <button type="button" aria-pressed={trip === 'before'} onClick={() => onTrip('before')}>{tr('여행 전')}</button>
        <button type="button" aria-pressed={trip === 'korea'} onClick={() => onTrip('korea')}>{tr('한국에서')}</button>
      </div>
      <h2>{trip === 'before' ? rich('떠나기 전에 <br>한국의 맛부터') : rich('오늘은 <br>뭐 드실래요?')}</h2>
    </div>
  )
}
