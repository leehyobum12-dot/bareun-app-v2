// 발주 내역: 날짜별과 품목별, 그리고 품목 하나의 기록
import { useState } from 'react'
import MobileFrame from '@/shared/ui/MobileFrame'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useMarketPrices, useRetailPrices } from '../hooks/useSupply'
import { dayText } from '@/shared/utils/day'
import { counter, findMarket, orderTotal, weightOf, won } from '../lib/supply'
import { comparePlaces, pricePer } from '../lib/places'
import { findRetail } from '../lib/retail'
import './owner.css'
import './supply.css'

const withYear = { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }

function Page({ title, onBack, children }) {
  return (
    <MobileFrame>
      <header className="ow-subheader">
        <button className="ow-back" onClick={onBack} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>
        <h1>{title}</h1>
      </header>
      <main className="ow-main">{children}</main>
    </MobileFrame>
  )
}

export function SupplyHistory({ supply, byItem, onTab, onOrder, onItem, onNew, onBack }) {
  const { orders, items, isError, refetch } = supply
  const [count, setCount] = useState(20)
  if (isError) return <Page title="발주 내역" onBack={onBack}><EmptyState title="발주 기록을 불러오지 못했어요" description="네트워크 연결을 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={() => refetch()} /></Page>
  if (!orders.length) return <Page title="발주 내역" onBack={onBack}><EmptyState title="아직 기록이 없어요" description="발주할 때마다 적으면 평소 수량을 알려 드려요." actionLabel="발주 기록하기" onAction={onNew} /></Page>
  return (
    <Page title="발주 내역" onBack={onBack}>
      <div className="sup-tabs" role="group" aria-label="보는 방법">
        <button className={`chip ${byItem ? '' : 'on'}`} aria-pressed={!byItem} onClick={() => onTab(false)}>날짜별</button>
        <button className={`chip ${byItem ? 'on' : ''}`} aria-pressed={byItem} onClick={() => onTab(true)}>품목별</button>
      </div>
      <ul className="sup-rows">
        {byItem
          ? items.map((item) => (
            <li key={item.key}>
              <button className="card sup-row" onClick={() => onItem(item.key)}>
                <span><strong>{item.name}</strong> <small>{item.unit}</small>
                  <em>{item.enough ? '평소' : '지난번'} {item.usual}{counter(item.unit)}{item.gap && `, ${item.gap}일마다`}</em></span>
                {item.last && <b>{won(item.last.price)}</b>}
                <Icon name="chevron-right" />
              </button>
            </li>
          ))
          : orders.slice(0, count).map((order) => (
            <li key={order.id}>
              <button className="card sup-row" onClick={() => onOrder(order.id)}>
                <span><strong>{dayText(order.day, withYear)}</strong>
                  <em>{order.items.map((i) => `${i.name} ${i.qty}${counter(i.unit)}`).join(', ')}</em></span>
                <b>{won(orderTotal(order.items))}</b>
                <Icon name="chevron-right" />
              </button>
            </li>
          ))}
      </ul>
      {!byItem && orders.length > count && <button className="btn btn-ghost" onClick={() => setCount(count + 20)}>더 보기</button>}
    </Page>
  )
}

export function SupplyItem({ item, supply, onBack }) {
  const { offers, per, within, compared, best, saving } = comparePlaces(item, supply.orders, supply.today)
  const { data: prices = [] } = useMarketPrices()
  const { data: retail = [] } = useRetailPrices()
  const word = counter(item.unit)
  const bars = item.history.slice(0, 6).reverse()
  const top = Math.max(...bars.map((b) => b.qty))
  const kg = weightOf(item.unit)
  const market = kg && item.last ? findMarket(item.name, prices) : null
  const mart = item.last ? findRetail(item.name, retail) : null
  const mine = item.last && pricePer(item.unit, item.last.price)
  return (
    <Page title={item.name} onBack={onBack}>
      <section className="card sup-card">
        <p className="ow-supply-sub">{item.enough ? '평소 발주량' : '지난번 발주량'} ({item.unit})</p>
        <h2 className="sup-big">한 번에 {item.usual}{word}{item.gap && `, ${item.gap}일마다`}</h2>
        <ol className="sup-bars" aria-label="최근 발주 수량">
          {bars.map((b, i) => (
            <li key={b.day} className={i === bars.length - 1 ? 'now' : ''}>
              <b>{b.qty}</b><i style={{ height: `${Math.max(4, (b.qty / top) * 96)}px` }} /><span>{dayText(b.day, { month: 'numeric', day: 'numeric' })}</span>
            </li>
          ))}
        </ol>
        <p className="field-hint">{item.enough ? `최근 ${Math.min(5, item.history.length)}번을 평균한 수량이에요.` : '세 번 적으면 평소 수량을 알려 드려요.'}</p>
      </section>
      <section className="card sup-card">
        <h2>{best ? `${best.place}에서 ${per}에 ${won(saving)} 더 싸게 샀어요` : '산 곳 비교'}</h2>
        {offers.length > 0 && (
          <ul className="sup-market">
            {offers.map((o) => (
              <li key={o.place}>
                <span><strong>{o.place}</strong><small>{dayText(o.day)}, {o.unit}</small></span>
                <span><b>{per} {won(o.price)}</b>{o === best ? <em className="sup-tag down">더 쌌던 곳</em> : o.old && <em className="sup-tag calm">오래된 가격</em>}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="field-hint">
          {!offers.length ? '발주할 때 산 곳과 가격을 적으면 어디가 더 쌌는지 비교해 드려요.'
            : compared > 1 ? `최근 ${within}일 안에 산 ${compared}곳을 비교했어요. 지금 가격은 다를 수 있으니 사기 전에 확인하세요.`
              : `최근 ${within}일 안에 두 곳 이상에서 사면 비교해 드려요. 가격이 자주 바뀌어 오래된 가격은 빼요.`}
        </p>
      </section>
      <section className="card sup-card">
        <h2>내가 산 가격</h2>
        {item.last ? (
          <dl className="sup-prices">
            <div><dt>지난번 <small>{dayText(item.last.day)}</small></dt><dd>1{word} {won(item.last.price)}</dd></div>
            <div><dt>가장 싸게 산 날 <small>{dayText(item.lowest.day)}</small></dt><dd>1{word} {won(item.lowest.price)}</dd></div>
            {mine && mine.price !== item.last.price && <div><dt>{mine.per}{mine.per === '1kg' ? '으로' : '로'} 바꾸면</dt><dd>{won(mine.price)}</dd></div>}
            {market && <div><dt>가락시장 평균 1kg <small>{dayText(market.day)}{market.variety !== item.name && `, ${market.variety}`}</small></dt><dd>{won(market.price)}</dd></div>}
            {mart && <div><dt>마트 평균 {mart.per} <small>{dayText(mart.day)} 조사</small></dt><dd>{won(mart.price)}</dd></div>}
          </dl>
        ) : <p className="field-hint">발주할 때 가격을 적으면 여기서 비교해 드려요.</p>}
        {market && <p className="field-hint">가락시장 가격은 서울 도매시장의 거래 평균이에요. 품종, 등급, 배송비에 따라 실제 가격은 달라요. 출처: 한국농수산식품유통공사</p>}
        {mart && <p className="field-hint">마트 가격은 {mart.goods.slice(0, 3).join(', ')}{mart.goods.length > 3 && ` 등 ${mart.goods.length}개`} 상품의 전국 평균이에요. 업소용 큰 포장은 보통 이보다 싸요. 출처: 한국소비자원 참가격</p>}
      </section>
    </Page>
  )
}
