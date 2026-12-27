// 라운지 첫 화면: 이번 달 발주, 오늘 할 일, 싼 곳을 한눈에
import { Card, More, Score } from '@/domains/admin/components/UsageParts'
import { TimeChart } from '@/domains/admin/components/UsageCharts'
import { dayText, todayKst } from '@/shared/utils/day'
import OwnerPage from '../components/OwnerPage'
import DateList from '../components/DateList'
import StorePreview from '../components/StorePreview'
import SupplyCard from '../components/SupplyCard'
import TodayCard from '../components/TodayCard'
import { useMarketPrices } from '../hooks/useSupply'
import { supplyDraft } from '../lib/drafts'
import { leftText, soonDates } from '../lib/ownerDates'
import { cheaperPlaces } from '../lib/places'
import { lastMonthSoFar, marketOf, monthlyTotals, trendOf, won } from '../lib/supply'

const toView = (view) => ({ to: '/owner', state: { view } })
const LINES = 5

function Scores({ supply, desk, months, cheaper, soon }) {
  const { rhythm, today, orders } = supply
  const now = months.at(-1)
  const next = !rhythm.gap ? '아직 몰라요' : rhythm.due ? '오늘' : dayText(rhythm.next)
  return (
    <div className="usage-tiles usage-scores">
      <Score main icon="clipboard-list" label="이번 달 발주 금액" value={now.total} unit="원" prev={lastMonthSoFar(orders, today)} prevLabel="지난달 이맘때" note={`${now.times}번 발주했어요`} />
      <Score icon="calendar" label="다음 발주" text={next} note={rhythm.gap ? `보통 ${rhythm.gap}일마다` : '세 번 적으면 알려 드려요'} />
      <Score icon="tag" label="싼 곳 찾은 품목" value={cheaper.length} unit="개" note={cheaper.length ? '산 곳끼리 비교했어요' : '산 곳을 적으면 비교해요'} />
      <Score icon="bell" label="곧 챙길 날짜" value={soon.length} unit="개" note={soon[0] ? `${soon[0].title}, ${leftText(soon[0].due, today)}` : desk.dates.length ? '30일 안에는 없어요' : '위생교육 같은 날을 적어 두세요'} />
    </div>
  )
}

function Approved({ store, supply, desk, onOpen }) {
  const { data: prices = [] } = useMarketPrices()
  const soon = soonDates(desk.dates, supply.today)
  const months = monthlyTotals(supply.orders, supply.today)
  const cheaper = cheaperPlaces(supply.items, supply.orders, supply.today)
  const market = marketOf(supply.items, prices)
  const ready = !supply.isLoading && !supply.isError
  return (
    <>
      {ready && !desk.isLoading && <Scores supply={supply} desk={desk} months={months} cheaper={cheaper} soon={soon} />}
      {/* 휴대폰에서는 한 줄로 풀고, 발주와 오늘 할 일(ow-first)을 먼저 보여 준다 */}
      <div className="ow-stack">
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
export default function OwnerHome({ store, supply, desk, locked, banner, onOpen }) {
  return (
    <OwnerPage title={store.store_name} sub={dayText(todayKst(), { month: 'long', day: 'numeric', weekday: 'long' })} cols>
      {banner}
      {!locked && <Approved store={store} supply={supply} desk={desk} onOpen={onOpen} />}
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
