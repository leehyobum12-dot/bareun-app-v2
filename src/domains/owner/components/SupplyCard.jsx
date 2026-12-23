// 사장님 라운지 맨 위: 오늘 발주할 날인지, 이번 달에 얼마나 썼는지
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { daysBetween, dayText } from '@/shared/utils/day'
import { counter, orderTotal, won } from '../lib/supply'

const names = (items) => {
  const shown = items.slice(0, 4).map((i) => `${i.name} ${i.usual}${counter(i.unit)}`).join(', ')
  return items.length > 4 ? `${shown} 외 ${items.length - 4}개` : shown
}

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
  const { orders, rhythm, suggested, today, isLoading, isError, refetch } = supply
  if (isLoading) return <div className="skeleton ow-supply-wait" role="status" aria-label="발주 기록을 불러오는 중" />
  if (isError) {
    return (
      <section className="card ow-supply">
        <p className="ow-supply-sub">발주 기록을 불러오지 못했어요.</p>
        <Button variant="ghost" block onClick={() => refetch()}>다시 시도</Button>
      </section>
    )
  }
  const [title, sub] = headline(rhythm, today)
  const month = orders.filter((o) => o.day.startsWith(today.slice(0, 7)))
  const ready = suggested.length > 0 && rhythm.last !== today
  return (
    <section className="card ow-supply reveal" aria-label="발주">
      <div className="ow-supply-head">
        <div>
          <p className="ow-supply-sub">{dayText(today, { month: 'long', day: 'numeric', weekday: 'long' })}</p>
          <h3>{title}</h3>
        </div>
        <span className="ow-supply-icon"><Icon name="clipboard-list" size={24} /></span>
      </div>
      {sub && <p className="ow-supply-sub">{sub}</p>}
      {ready && !hasDraft && <p className="ow-supply-names">{names(suggested)}</p>}
      <Button size="lg" block onClick={() => onOpen('order')}>
        {hasDraft ? '적던 발주 이어서 적기' : ready ? '평소대로 채워서 시작' : '발주 기록하기'}
      </Button>
      {orders.length > 0 && (
        <dl className="ow-supply-month">
          <div><dt>이번 달 발주</dt><dd>{month.length}번</dd></div>
          <div><dt>이번 달 금액</dt><dd><strong>{won(month.reduce((sum, o) => sum + orderTotal(o.items), 0))}</strong></dd></div>
        </dl>
      )}
    </section>
  )
}
