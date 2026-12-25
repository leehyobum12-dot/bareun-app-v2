// 시세와 상품. 공공 시세와 광고는 칸을 나눠, 광고 상품이 시세보다 싸다고 읽히지 않게 한다
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import ShopSlot from '@/shared/ui/ShopSlot'
import { useAuth } from '@/domains/auth'
import { sponsorFor } from '@/core/lib/sponsor'
import { OWNER_SHOP_PRODUCTS } from '@/core/config/shop'
import { useMarketPrices, useRetailPrices } from '../hooks/useSupply'
import { dayText } from '@/shared/utils/day'
import { counter, findMarket, trendOf, won } from '../lib/supply'
import { comparePlaces } from '../lib/places'
import { againstRetail, findRetail, retailTag } from '../lib/retail'
import './owner.css'
import './supply.css'

export default function SupplyPrices({ supply, onItem, onBack }) {
  const { user } = useAuth()
  const { data: prices = [], isLoading, isError, refetch } = useMarketPrices()
  const retail = useRetailPrices()
  const mine = supply.items.map((item) => ({ ...item, market: findMarket(item.name, prices) }))
  const matched = [...new Map(mine.filter((i) => i.market).map((i) => [i.market.item + i.market.variety, i])).values()]
  const day = matched.map((i) => i.market.day).sort().at(-1)
  const mart = supply.items.map((item) => ({ item, found: findRetail(item.name, retail.data ?? []) })).filter((m) => m.found)
  const martDay = mart.map((m) => m.found.day).sort().at(-1)
  const bought = mine.filter((i) => i.last && i.history.filter((h) => h.price).length > 1)
  // 단위만 다른 같은 품목은 비교 결과가 같으니 한 번만 보여 준다
  const cheaper = [...new Map(supply.items.map((item) => ({ item, ...comparePlaces(item, supply.orders, supply.today) }))
    .filter((c) => c.best).map((c) => [`${c.item.name}|${c.per}|${c.best.place}`, c])).values()]
  const showShop = OWNER_SHOP_PRODUCTS.length > 0 && sponsorFor(user) === 'shop'

  return (
    <MobileFrame>
      <header className="ow-subheader">
        <button className="ow-back" onClick={onBack} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>
        <h1>시세와 상품</h1>
      </header>
      <main className="ow-main">
        <section className="card sup-card">
          <h2>어디가 더 쌌을까요?</h2>
          {cheaper.length > 0 ? (
            <>
              <ul className="sup-market">
                {cheaper.slice(0, 20).map(({ item, best, per, saving }) => (
                  <li key={item.key}>
                    <button onClick={() => onItem(item.key)}>
                      <span><strong>{item.name}</strong><small>{best.place}, {dayText(best.day)}</small></span>
                      <span><b>{per} {won(best.price)}</b><small>{won(saving)} 더 쌌어요</small></span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="field-hint">내가 최근에 산 곳끼리만 비교했어요. 지금 가격은 다를 수 있어요.</p>
            </>
          ) : <p className="field-hint">발주할 때 산 곳을 적어 보세요. 같은 품목을 두 곳 이상에서 사면 어디가 더 쌌는지 알려 드려요.</p>}
        </section>

        <section className="card sup-card">
          <div className="sup-card-head"><h2>내 품목 도매 시세</h2>{day && <small>{dayText(day)} 기준</small>}</div>
          {isLoading ? <p className="field-hint" role="status">시세를 불러오는 중이에요.</p>
            : isError ? <><p className="field-hint">시세를 불러오지 못했어요.</p><Button variant="ghost" block onClick={() => refetch()}>다시 시도</Button></>
              : !prices.length ? <p className="field-hint">시세를 준비하고 있어요. 준비되면 여기에 나와요.</p>
                : !matched.length ? <p className="field-hint">발주 기록에 시세가 있는 품목이 없어요. 품목 이름을 ‘양파’, ‘배추’처럼 적으면 찾아 드려요.</p>
                  : (
                    <>
                      <ul className="sup-market">
                        {matched.map(({ key, name, market }) => {
                          const trend = trendOf(market)
                          return (
                            <li key={key}>
                              <span><strong>{name}</strong><small>{market.variety !== name && `${market.variety}, `}1kg</small></span>
                              <span><b>{won(market.price)}</b>{trend && <em className={`sup-tag ${trend.tone}`}>{trend.text}</em>}</span>
                            </li>
                          )
                        })}
                      </ul>
                      <p className="field-hint">서울 가락시장에서 거래한 평균 가격이에요. 품종과 등급, 배송비에 따라 실제 가격은 달라요.<br />출처: 한국농수산식품유통공사</p>
                    </>
                  )}
        </section>

        <section className="card sup-card">
          <div className="sup-card-head"><h2>내 품목 마트 가격</h2>{martDay && <small>{dayText(martDay)} 조사</small>}</div>
          {retail.isLoading ? <p className="field-hint" role="status">마트 가격을 불러오는 중이에요.</p>
            : retail.isError ? <><p className="field-hint">마트 가격을 불러오지 못했어요.</p><Button variant="ghost" block onClick={() => retail.refetch()}>다시 시도</Button></>
              : !retail.data.length ? <p className="field-hint">마트 가격을 준비하고 있어요. 준비되면 여기에 나와요.</p>
                : !mart.length ? <p className="field-hint">발주 기록에 마트 가격이 있는 품목이 없어요. 품목 이름을 ‘식용유’, ‘설탕’처럼 적으면 찾아 드려요.</p>
                  : (
                    <>
                      <ul className="sup-market">
                        {mart.slice(0, 20).map(({ item, found }) => {
                          const mine = againstRetail(item, found, supply.today)
                          const tag = mine && retailTag(mine)
                          return (
                            <li key={item.key}>
                              <button onClick={() => onItem(item.key)}>
                                <span><strong>{item.name}</strong><small>{mine ? `내가 산 가격 ${found.per} ${won(mine.price)}` : item.unit}</small></span>
                                <span><b>{found.per} {won(found.price)}</b>{tag && <em className={`sup-tag ${tag.tone}`}>{tag.text}</em>}</span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                      <p className="field-hint">전국 대형마트와 슈퍼에서 파는 작은 포장의 평균 가격이에요. 업소용 큰 포장은 보통 이보다 싸요.<br />출처: 한국소비자원 참가격</p>
                    </>
                  )}
        </section>

        {bought.length > 0 && (
          <section className="card sup-card">
            <h2>내가 가장 싸게 산 가격</h2>
            <ul className="sup-market">
              {bought.slice(0, 20).map((item) => (
                <li key={item.key}>
                  <button onClick={() => onItem(item.key)}>
                    <span><strong>{item.name}</strong><small>1{counter(item.unit)}, {dayText(item.lowest.day)}</small></span>
                    <span><b>{won(item.lowest.price)}</b>
                      <small>{item.last.price > item.lowest.price ? `지난번엔 ${won(item.last.price - item.lowest.price)} 더 냈어요` : '지난번 가격이에요'}</small></span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {showShop && (
          <section>
            <ShopSlot products={OWNER_SHOP_PRODUCTS} count={3} />
            <p className="field-hint sup-shop-note">모든 사장님에게 같은 상품이 보여요. 발주 기록으로 고르지 않아요.</p>
          </section>
        )}
      </main>
    </MobileFrame>
  )
}
