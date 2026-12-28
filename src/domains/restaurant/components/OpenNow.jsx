// 가게 상세: 지금 영업 중인지. 가게가 적은 시간, 공공 자료, 손님 여럿이 같게 알려 준 시간만 쓴다
import { tr } from '@/core/i18n'
import { openNow } from '../lib/openNow'
import { hourItems } from './HourRows'

const SAY = {
  open: (until) => (until ? tr('영업시간이에요 · {time}까지', { time: until }) : tr('24시간 영업')),
  break: (until) => tr('준비시간이에요 · {time}까지', { time: until }),
  closed: () => tr('영업시간이 아니에요'),
}

/** 자료의 값. 손님 한 분의 말은 '영업 중'의 근거로 쓰지 않는다 */
function sure({ shown, publicText } = {}) {
  if (shown?.source === 'public') return publicText
  return shown?.people > 1 ? shown.value : null
}

export default function OpenNow({ store, facts, today }) {
  // 사장님이 오늘 쉰다거나 재료가 떨어졌다고 알렸으면 위의 알림이 답이다
  if (today) return null
  const items = Object.fromEntries(hourItems(store, facts).map((item) => [item.kind, item]))
  const hours = store.open_time ? `${store.open_time.slice(0, 5)}~${store.close_time?.slice(0, 5)}` : sure(items.hours)
  const now = openNow(hours, store.closed_days || sure(items.closed))
  if (!now) return null
  return <div className="rd-row"><dt>{tr('지금')}</dt><dd><strong className={`rd-open rd-open--${now.state}`}>{SAY[now.state](now.until)}</strong></dd></div>
}
