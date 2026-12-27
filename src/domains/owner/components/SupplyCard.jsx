// 라운지 첫 화면: 오늘 발주할 날인지, 무엇을 얼마나 살지
import Button from '@/shared/ui/Button'
import { daysBetween, dayText } from '@/shared/utils/day'
import { counter } from '../lib/supply'

const SHOWN = 6

function headline({ last, gap, next, due }, today) {
  if (!last) return ['발주를 기록해 보세요', '세 번 적으면 평소 수량과 발주하는 날을 알려 드려요.']
  if (last === today) return ['오늘 발주를 기록했어요', gap ? `다음 발주는 보통 ${dayText(next)}이에요.` : '']
  if (due) {
    const late = daysBetween(next, today)
    return [late ? '발주할 때가 지났어요' : '오늘은 보통 발주하는 날이에요', `보통 ${gap}일마다, 지난 발주는 ${daysBetween(last, today)}일 전이에요.`]
  }
  return [gap ? `다음 발주는 보통 ${dayText(next)}이에요` : `지난 발주는 ${dayText(last)}이에요`, gap ? `보통 ${gap}일마다 발주해요.` : '세 번 적으면 평소 수량을 알려 드려요.']
}

export default function SupplyCard({ supply, hasDraft, onOpen }) {
  const { rhythm, suggested, today, isLoading, isError, refetch } = supply
  if (isLoading) return <div className="skeleton ow-supply-wait" role="status" aria-label="발주 기록을 불러오는 중" />
  if (isError) {
    return (
      <section className="card desk-card ow-supply" aria-label="발주">
        <p className="field-hint">발주 기록을 불러오지 못했어요.</p>
        <Button variant="ghost" block onClick={() => refetch()}>다시 시도</Button>
      </section>
    )
  }
  const [title, sub] = headline(rhythm, today)
  const ready = suggested.length > 0 && rhythm.last !== today && !hasDraft
  return (
    <section className="card desk-card ow-supply" aria-label="발주">
      <div>
        <h2>{title}</h2>
        {sub && <p className="field-hint">{sub}</p>}
      </div>
      {ready && (
        <ul className="ow-supply-items" aria-label="평소에 사는 수량">
          {suggested.slice(0, SHOWN).map((i) => <li key={i.key}><span>{i.name}</span> <b>{i.usual}{counter(i.unit)}</b></li>)}
          {suggested.length > SHOWN && <li><span>외 {suggested.length - SHOWN}개</span></li>}
        </ul>
      )}
      <Button size="lg" block onClick={() => onOpen('order')}>
        {hasDraft ? '적던 발주 이어서 적기' : ready ? '평소대로 채워서 시작' : '발주 기록하기'}
      </Button>
    </section>
  )
}
