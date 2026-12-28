// 라운지 첫 화면: 이번 달 발주, 오늘 할 일, 싼 곳을 한눈에
import { Card, More, Score } from '@/domains/admin/components/UsageParts'
import { TimeChart } from '@/domains/admin/components/UsageCharts'
import { dayText, todayKst } from '@/shared/utils/day'
import OwnerPage from '../components/OwnerPage'
import DateList from '../components/DateList'
import StorePreview from '../components/StorePreview'
import TodayList from '../components/TodayList'
import SupplyCard from '../components/SupplyCard'
import TodayCard from '../components/TodayCard'
import { useMarketPrices } from '../hooks/useSupply'
import { supplyDraft } from '../lib/drafts'
import { soonDates } from '../lib/ownerDates'
import { cheaperPlaces, missedSaving } from '../lib/places'
import { stockRows } from '../lib/team'
import { missing, todayBook } from '../lib/today'
import { marketOf, monthlyTotals, trendOf, won } from '../lib/supply'

import './team.css'

const toView = (view) => ({ to: '/owner', state: { view } })
const LINES = 5

function Scores({ book, short, counted }) {
  return (
    <div className="usage-tiles usage-scores">
      <Score main icon="chart" label="오늘 매출" text={book.sales == null ? '아직 없어요' : won(book.sales)} note={book.sales == null ? '마감 때 적어 주세요' : '적은 것 기준'} />
      <Score icon="clipboard-list" label="오늘 쓴 돈" text={won(book.spent)} note="적은 것 기준" />
      <Score icon="users" label="오늘 근무 적은 직원" value={book.workers} unit="명" note="근무를 적은 사람" />
      <Score icon="alert" label="부족한 재고" value={short.length} unit="개" note={short.length ? short.slice(0, 2).map((r) => r.name).join(', ') : counted ? '센 것 기준' : '재고를 세면 알려 드려요'} />
    </div>
  )
}

/** 지난 30일 동안 가장 싼 곳 값으로 샀다면 덜 썼을 금액. 첫 화면 맨 위에 크게 둔다 */
function Saving({ missed }) {
  return (
    <section className="card ow-saving" aria-label="더 싼 곳에서 샀다면">
      <p>지난 30일 동안 가장 싼 곳 값으로 샀다면</p>
      <strong>{won(missed)} 덜 썼어요</strong>
      <small>내가 산 곳끼리 견줬고, 가격과 산 곳을 적은 품목만 셌어요</small>
      <More {...toView('prices')}>어디가 쌌는지 보기</More>
    </section>
  )
}

function Approved({ store, supply, desk, team, calendar, onOpen }) {
  const { data: prices = [] } = useMarketPrices()
  const soon = soonDates(desk.dates, supply.today)
  const months = monthlyTotals(supply.orders, supply.today)
  const cheaper = cheaperPlaces(supply.items, supply.orders, supply.today)
  const missed = missedSaving(supply.items, supply.orders, supply.today)
  const market = marketOf(supply.items, prices)
  const ready = !supply.isLoading && !supply.isError && !team.isLoading && !team.isError
  const data = { ...team, orders: supply.orders, events: calendar.events }
  const book = todayBook(data, supply.today)
  const short = stockRows(team.stock, supply.items, supply.orders).filter((r) => r.status === 'out' || r.status === 'low')
  return (
    <>
      {ready && missed > 0 && <Saving missed={missed} />}
      {ready && <Scores book={book} short={short} counted={team.stock.length > 0} />}
      {/* 휴대폰에서는 한 줄로 풀고, 발주와 오늘 할 일(ow-first)을 먼저 보여 준다 */}
      <div className="ow-stack">
        {ready && <TodayList title="오늘 적은 것" rows={book.done} action="보기" />}
        {ready && <TodayList title="빠진 것" rows={missing(data, supply.today)} action="적기" />}
        <SupplyCard supply={supply} hasDraft={Boolean(supplyDraft.get(store.id))} onOpen={onOpen} />
        {ready && supply.orders.length > 0 && (
          <Card title="달마다 쓴 발주 금액" sub="가격을 적은 품목만 더했어요" action={<More {...toView('orders')}>발주 내역</More>}>
            <TimeChart kind="bar" label="달마다 쓴 발주 금액" format={(n) => (n ? `${Number((n / 10000).toFixed(1)).toLocaleString('ko-KR')}만` : '0')}
              points={months.map(({ month, total }) => ({ label: `${Number(month.slice(5))}월, ${won(total)}`, short: `${Number(month.slice(5))}월`, value: total }))} />
          </Card>
        )}
        {cheaper.length > 0 && (
          <Card title="어디가 더 쌌을까요?" sub="내가 최근에 산 곳끼리 비교했어요" action={<More {...toView('prices')}>자세히</More>}>
            <ul className="sup-market">
              {cheaper.slice(0, LINES).map(({ item, best, per, saving }) => (
                <li key={item.key}>
                  <span><strong>{item.name}</strong><small>{best.place}, {dayText(best.day)}</small></span>
                  <span><b>{per} {won(best.price)}</b><small>{won(saving)} 더 쌌어요</small></span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      <div className="ow-stack">
        <TodayCard storeId={store.id} desk={desk} onTell={() => onOpen('tell')} />
        {soon.length > 0 && (
          <Card className="ow-soon" title="곧 챙길 날짜" action={<More {...toView('dates')}>모두 보기</More>}>
            <DateList storeId={store.id} dates={soon.slice(0, LINES)} onEdit={(id) => onOpen('date', id)} />
          </Card>
        )}
        {market.length > 0 && (
          <Card title="내 품목 도매 시세" sub="서울 가락시장 거래 평균, 출처 한국농수산식품유통공사" action={<More {...toView('prices')}>자세히</More>}>
            <ul className="sup-market">
              {market.slice(0, LINES).map(({ key, name, market: found }) => {
                const trend = trendOf(found)
                return (
                  <li key={key}>
                    <span><strong>{name}</strong><small>1kg, {dayText(found.day)}</small></span>
                    <span><b>{won(found.price)}</b>{trend && <em className={`sup-tag ${trend.tone}`}>{trend.text}</em>}</span>
                  </li>
                )
              })}
            </ul>
          </Card>
        )}
        <StorePreview store={store} />
      </div>
    </>
  )
}

/** banner: 심사 중이거나 반려됐을 때의 안내 */
export default function OwnerHome({ store, supply, desk, locked, banner, onOpen, team, calendar }) {
  return (
    <OwnerPage title={store.store_name} sub={dayText(todayKst(), { month: 'long', day: 'numeric', weekday: 'long' })} cols>
      {banner}
      {!locked && <Approved store={store} supply={supply} desk={desk} team={team} calendar={calendar} onOpen={onOpen} />}
      {locked && (
        <section className="card desk-card">
          <h2>승인되면 쓸 수 있어요</h2>
          <ul className="ow-later">
            <li>발주 기록과 평소 수량, 산 곳 가격 비교</li>
            <li>도매 시세와 마트 가격</li>
            <li>메뉴 재료비 계산, 챙길 날짜 알림</li>
            <li>손님에게 오늘 영업과 소식 알리기</li>
          </ul>
        </section>
      )}
      {locked && <StorePreview store={store} />}
    </OwnerPage>
  )
}
