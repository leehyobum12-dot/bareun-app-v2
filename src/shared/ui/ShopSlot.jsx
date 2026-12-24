// shared/ui/ShopSlot.jsx — 회원에게 보이는 쿠팡 상품 (구글 코드를 쓰지 않고 앱이 직접 그린다)
import Icon from '@/shared/ui/Icon'
import { SHOP_PRODUCTS } from '@/core/config/shop'
import { openExternalLink } from '@/core/utils/openLink'
import { rich, tr } from '@/core/i18n'

/**
 * from부터 count개를 차례로 보여 준다. 끝까지 가면 처음으로 돌아간다.
 * 누르기 전에는 쿠팡으로 아무 요청도 가지 않는다.
 */
export default function ShopSlot({ products = SHOP_PRODUCTS, from = 0, count = 1, className = '' }) {
  const total = products.length
  const items = Array.from({ length: Math.min(count, total) }, (_, i) => products[(from + i) % total])

  return (
    <aside className={`shop-slot ${className}`} aria-label={tr('광고')}>
      <p className="shop-slot-notice">{rich('<b>광고</b> · 이 상품을 구매하시면 바른인증식당이 쿠팡에서 수수료를 받습니다.')}</p>
      <ul>
        {items.map((p) => (
          <li key={p.id}>
            <a href={p.url} target="_blank" rel="sponsored noopener noreferrer"
              onClick={(e) => { e.preventDefault(); if (p.url) openExternalLink(p.url) }}>
              <span className="shop-slot-pic">
                {p.image ? <img src={p.image} alt="" loading="lazy" width="64" height="64" /> : <Icon name="bag" size={28} />}
              </span>
              <span className="shop-slot-text"><strong>{p.name}</strong>{p.note && <small>{p.note}</small>}</span>
              <span className="shop-slot-go">{tr('쿠팡에서 보기')}<Icon name="chevron-right" size={18} /></span>
            </a>
          </li>
        ))}
      </ul>
    </aside>
  )
}
