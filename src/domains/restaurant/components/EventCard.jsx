// 가게 상세의 행사 한 건. 쿠폰을 만들지 않고, 조건을 정해진 칸으로만 보여 준다
import { eventTitle, eventWhen, wonText } from '@/shared/utils/storeEvent'
import { dayText } from '@/shared/utils/day'
import { tr } from '@/core/i18n'

export default function EventCard({ event: e }) {
  return (
    <article className="rd-event">
      <p className="rd-event-from">{tr('사장님이 알린 행사')}</p>
      <h3>{eventTitle(e)}</h3>
      {e.price != null && (
        <p className="rd-event-price">
          {e.regular != null && <s>{tr('평소 {price}', { price: wonText(e.regular) })}</s>}
          <strong>{wonText(e.price)}</strong>
        </p>
      )}
      <dl>
        <dt>{tr('언제')}</dt><dd>{eventWhen(e)}</dd>
        <dt>{tr('기간')}</dt><dd>{tr('{day}까지', { day: dayText(e.until) })}</dd>
        {e.note && <><dt>{tr('조건')}</dt><dd>{e.note}</dd></>}
      </dl>
      <p className="rd-event-how">{tr('쿠폰은 필요 없어요. 주문할 때 이 화면을 보여 주세요.')}</p>
    </article>
  )
}
