// domains/foreign/components/AskLink.jsx — 궁금한 것을 물어보는 곳(/help)으로 가는 줄
import { Link } from 'react-router-dom'
import Icon from '@/shared/ui/Icon'
import { tr } from '@/core/i18n'

export default function AskLink() {
  return (
    <Link to="/help" className="fr-ask">
      <Icon name="info" size={24} />
      <span><b>{tr('문의하기')}</b><small>{tr('궁금한 점이나 불편한 점을 알려 주세요')}</small></span>
      <Icon name="chevron-right" size={22} />
    </Link>
  )
}
