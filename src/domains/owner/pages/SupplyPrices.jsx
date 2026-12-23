// 시세와 상품. 공공 시세와 광고는 칸을 나눠, 광고 상품이 시세보다 싸다고 읽히지 않게 한다
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import ShopSlot from '@/shared/ui/ShopSlot'
import { useAuth } from '@/domains/auth'
import { sponsorFor } from '@/core/lib/sponsor'
import { OWNER_SHOP_PRODUCTS } from '@/core/config/shop'
import { useMarketPrices } from '../hooks/useSupply'
import { dayText } from '@/shared/utils/day'
import { counter, findMarket, trendOf, won } from '../lib/supply'
import './owner.css'
import './supply.css'

export default function SupplyPrices({ supply, onItem, onBack }) {
  const { user } = useAuth()
  const { data: prices = [], isLoading, isError, refetch } = useMarketPrices()
  const mine = supply.items.map((item) => ({ ...item, market: findMarket(item.name, prices) }))
  const matched = [...new Map(mine.filter((i) => i.market).map((i) => [i.market.item + i.market.variety, i])).values()]
  const day = matched.map((i) => i.market.day).sort().at(-1)
  const bought = mine.filter((i) => i.last && i.history.filter((h) => h.price).length > 1)
  const showShop = OWNER_SHOP_PRODUCTS.length > 0 && sponsorFor(user) === 'shop'

  return (
    <MobileFrame>
      <header className="ow-subheader">
        <button className="ow-back" onClick={onBack} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>
        <h1>시세와 상품</h1>
      </header>
      <main className="ow-main">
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
                              <span><strong>{name}</strong><small>전국 평균, 1kg</small></span>
                              <span><b>{won(market.price)}</b>{trend && <em className={`sup-tag ${trend.tone}`}>{trend.text}</em>}</span>
                            </li>
                          )
                        })}
                      </ul>
                      <p className="field-hint">참고용이에요. 품종과 등급에 따라 실제 가격은 달라요.<br />출처: 한국농수산식품유통공사</p>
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
