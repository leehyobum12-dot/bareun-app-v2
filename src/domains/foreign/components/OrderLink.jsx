// domains/foreign/components/OrderLink.jsx — 한국어 주문 카드로 가는 단추
import { Link } from 'react-router-dom'
import Icon from '@/shared/ui/Icon'
import { tr } from '@/core/i18n'

export default function OrderLink() {
  return (
    <Link to="/order" className="fr-order">
      <Icon name="message" size={26} />
      <span><b>{tr('한국어로 주문하기')}</b><small>{tr('문장을 고르고 휴대폰을 보여 주세요')}</small></span>
      <Icon name="chevron-right" size={22} />
    </Link>
  )
}
