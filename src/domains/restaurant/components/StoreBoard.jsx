// 가게 상세: 사장님이 알린 오늘 영업, 행사, 소식(showNews가 아니면 feed의 StoreFeed가 보여 준다). 알린 것이 없거나 못 불러오면 자리를 차지하지 않는다
import Icon from '@/shared/ui/Icon'
import { dayText, todayKst } from '@/shared/utils/day'
import { noticeText } from '@/shared/utils/storeToday'
import { useStoreBoard } from '../hooks/useStoreBoard'
import { tr } from '@/core/i18n'
import EventCard from './EventCard'
import { useStoreEvents } from '../hooks/useStoreEvents'

export default function StoreBoard({ storeId, onReport, showNews = true }) {
  const data = useStoreBoard(storeId)
  const events = useStoreEvents(storeId) ?? []
  const today = data?.today
  const news = (showNews && data?.news) || []
  if (!today && !news.length && !events.length) return null
  return (
    <div className="rd-board">
      {today && (
        <div className={`rd-notice ${today.status}`} role="status">
          <Icon name="calendar" size={22} />
          <p><strong>{noticeText(today, todayKst())}</strong>{today.note && <span>{today.note}</span>}</p>
        </div>
      )}
      {events.length > 0 && (
        <section className="rd-events" aria-label={tr('행사')}>
          {events.map((e) => <EventCard key={e.id} event={e} />)}
          <button type="button" className="rd-report" onClick={() => onReport('event')}><Icon name="flag" size={18} />{tr('행사 신고하기')}</button>
        </section>
      )}
      {news.length > 0 && (
        <section className="rd-news" aria-labelledby="rd-news-title">
          <h3 id="rd-news-title">{tr('사장님 소식')}</h3>
          <ul>
            {news.map((n) => (
              <li key={n.id}><p>{n.body}</p><small>{dayText(new Date(n.at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }))}</small></li>
            ))}
          </ul>
          <button type="button" className="rd-report" onClick={() => onReport('news')}><Icon name="flag" size={18} />{tr('소식 신고하기')}</button>
        </section>
      )}
    </div>
  )
}
