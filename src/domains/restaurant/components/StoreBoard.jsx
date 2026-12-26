// 가게 상세: 사장님이 알린 오늘 영업과 소식. 알린 것이 없거나 못 불러오면 자리를 차지하지 않는다
import Icon from '@/shared/ui/Icon'
import { dayText, todayKst } from '@/shared/utils/day'
import { noticeText } from '@/shared/utils/storeToday'
import { useStoreBoard } from '../hooks/useStoreBoard'
import { tr } from '@/core/i18n'

export default function StoreBoard({ storeId, onReport }) {
  const data = useStoreBoard(storeId)
  if (!data?.today && !data?.news?.length) return null
  const { today, news } = data
  return (
    <div className="rd-board">
      {today && (
        <div className={`rd-notice ${today.status}`} role="status">
          <Icon name="calendar" size={22} />
          <p><strong>{noticeText(today, todayKst())}</strong>{today.note && <span>{today.note}</span>}</p>
        </div>
      )}
      {news.length > 0 && (
        <section className="rd-news" aria-labelledby="rd-news-title">
          <h3 id="rd-news-title">{tr('사장님 소식')}</h3>
          <ul>
            {news.map((n) => (
              <li key={n.id}><p>{n.body}</p><small>{dayText(new Date(n.at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }))}</small></li>
            ))}
          </ul>
          <button type="button" className="rd-report" onClick={onReport}><Icon name="flag" size={18} />{tr('소식 신고하기')}</button>
        </section>
      )}
    </div>
  )
}
