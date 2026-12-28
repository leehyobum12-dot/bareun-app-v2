// 분야별 현황판: 발주, 메뉴, 가게
import { Card, More, Score } from '@/domains/admin/components/UsageParts'
import { TimeChart } from '@/domains/admin/components/UsageCharts'
import Button from '@/shared/ui/Button'
import { dayText, todayKst } from '@/shared/utils/day'
import OwnerPage from '../components/OwnerPage'
import StorePreview from '../components/StorePreview'
import TodayCard from '../components/TodayCard'
import { costOf, withLivePrices } from '../lib/menuCost'
import { cheaperPlaces } from '../lib/places'
import { itemKey, lastMonthSoFar, monthlyTotals, won } from '../lib/supply'
import { STOCK_TEXT, stockRows } from '../lib/team'
import './owner.css'
import './supply.css'
import './desk.css'
import './team.css'

const to = (view) => ({ to: '/owner', state: { view } })

export function SupplyBoard({ supply, team, onOpen }) {
  const { orders, items, rhythm, today } = supply
  const months = monthlyTotals(orders, today)
  const short = stockRows(team.stock, items, orders).filter((r) => r.status === 'out' || r.status === 'low')
  const cheaper = cheaperPlaces(items, orders, today)
  const spent = new Map()
  for (const item of orders.filter((o) => o.day.startsWith(today.slice(0, 7))).flatMap((o) => o.items)) {
    const key = itemKey(item)
    spent.set(key, { name: item.name, total: (spent.get(key)?.total ?? 0) + (item.price ?? 0) * item.qty })
  }
  const top = [...spent.values()].filter((i) => i.total > 0).sort((a, b) => b.total - a.total).slice(0, 5)
  return (
    <OwnerPage title="발주 현황" action={<Button size="sm" onClick={() => onOpen('order')}>발주 적기</Button>}>
      <div className="usage-tiles usage-scores">
        <Score main icon="clipboard-list" label="이번 달 발주 금액" value={months.at(-1).total} unit="원" prev={lastMonthSoFar(orders, today)} prevLabel="지난달 이맘때" note={`${months.at(-1).times}번 발주`} />
        <Score icon="calendar" label="다음 발주" text={!rhythm.gap ? '아직 몰라요' : rhythm.due ? '오늘' : dayText(rhythm.next)} note={rhythm.gap ? `보통 ${rhythm.gap}일마다` : '세 번 적으면 알려 드려요'} />
        <Score icon="alert" label="부족한 재고" value={short.length} unit="개" note={team.stock.length ? '센 것 기준' : '재고를 세면 알려 드려요'} />
        <Score icon="tag" label="싼 곳 찾은 품목" value={cheaper.length} unit="개" note="산 곳끼리 비교" />
      </div>
      {short.length > 0 && (
        <Card title="부족한 재고" action={<More {...to('stock')}>재고 보기</More>}>
          <ul className="sup-market">
            {short.slice(0, 6).map((r) => <li key={r.key}><span><strong>{r.name}</strong><small>{r.unit}</small></span><span><b>{r.have}</b><small>{STOCK_TEXT[r.status]}</small></span></li>)}
          </ul>
        </Card>
      )}
      {orders.length > 0 && (
        <Card title="달마다 쓴 발주 금액" action={<More {...to('orders')}>발주 내역</More>}>
          <TimeChart kind="bar" label="달마다 쓴 발주 금액" format={(n) => (n ? `${Number((n / 10000).toFixed(1)).toLocaleString('ko-KR')}만` : '0')}
            points={months.map(({ month, total }) => ({ label: `${Number(month.slice(5))}월, ${won(total)}`, short: `${Number(month.slice(5))}월`, value: total }))} />
        </Card>
      )}
      {top.length > 0 && (
        <Card title="이번 달 많이 쓴 품목">
          <ul className="sup-market">{top.map((i) => <li key={i.name}><span><strong>{i.name}</strong></span><span><b>{won(i.total)}</b></span></li>)}</ul>
        </Card>
      )}
    </OwnerPage>
  )
}

export function MenuBoard({ supply, desk, onOpen }) {
  const rows = desk.menus.map((note) => {
    const before = costOf(note).cost
    const now = costOf(withLivePrices(note, supply.items)).cost
    return { note, now, up: now - before, rate: note.price ? Math.round((now / note.price) * 100) : null }
  })
  const rated = rows.filter((r) => r.rate != null).sort((a, b) => b.rate - a.rate)
  const average = rated.length ? Math.round(rated.reduce((s, r) => s + r.rate, 0) / rated.length) : null
  const risen = rows.filter((r) => r.up > 0)
  return (
    <OwnerPage title="메뉴 현황" action={<Button size="sm" onClick={() => onOpen('menu-note')}>새 메뉴 적기</Button>}>
      <div className="usage-tiles usage-scores">
        <Score main icon="soup" label="적어 둔 메뉴" value={rows.length} unit="개" note="메뉴 노트 기준" />
        <Score icon="chart" label="평균 재료비 비율" text={average == null ? '-' : `${average}%`} note="판매가에서 재료비의 몫" />
        <Score icon="alert" label="재료값이 오른 메뉴" value={risen.length} unit="개" note={risen.length ? '발주 가격 기준' : '오른 메뉴가 없어요'} />
        <Score icon="tag" label="가장 남는 메뉴" text={rated.at(-1)?.note.name ?? '-'} note={rated.length ? `재료비 ${rated.at(-1).rate}%` : '판매가를 적으면 알려 드려요'} />
      </div>
      {rated.length > 0 && (
        <Card title="재료비 비율이 높은 순서" action={<More {...to('menus')}>메뉴 노트</More>}>
          <ul className="sup-market">
            {rated.slice(0, 8).map((r) => (
              <li key={r.note.id}>
                <span><strong>{r.note.name}</strong><small>재료비 {won(r.now)}, 판매가 {won(r.note.price)}</small></span>
                <span><b>{r.rate}%</b>{r.up > 0 && <em className="sup-tag up">{won(r.up)} 올랐어요</em>}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {!rows.length && <section className="card desk-card"><h2>메뉴 노트를 적어 보세요</h2><p className="field-hint">재료를 적으면 한 그릇 재료비를 셈해 드려요.</p></section>}
    </OwnerPage>
  )
}

export function ShopBoard({ store, desk, onOpen }) {
  const hidden = desk.news.filter((n) => n.hidden).length
  return (
    <OwnerPage title="가게 현황" sub={dayText(todayKst(), { month: 'long', day: 'numeric', weekday: 'long' })}>
      <div className="usage-tiles usage-scores">
        <Score main icon="megaphone" label="올린 소식" value={desk.news.length} unit="개" note={hidden ? `관리자가 숨긴 것 ${hidden}개` : '손님에게는 60일 것만 보여요'} />
        <Score icon="calendar" label="챙길 날짜" value={desk.dates.length} unit="개" note="적어 둔 날" />
      </div>
      <TodayCard storeId={store.id} desk={desk} onTell={() => onOpen('tell')} />
      <StorePreview store={store} />
    </OwnerPage>
  )
}
