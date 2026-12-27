// 첫 화면과 할 일에서 곧 생길 문제를 한 줄로 알린다. 없거나 읽지 못하면 아무것도 보이지 않는다
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Icon from '@/shared/ui/Icon'
import { risksQuery } from '../api/admin.api'
import '../pages/status.css'

export default function RiskBanner() {
  const { data } = useQuery(risksQuery)
  const urgent = data?.filter((r) => r.level === 'bad') ?? []
  if (!urgent.length) return null
  return (
    <Link className="status-now warn risk-banner" to="/admin/risks">
      <Icon name="alert" size={28} />
      <div><h2>{urgent[0].name}{urgent.length > 1 && ` 외 ${urgent.length - 1}가지`}</h2><p>{urgent[0].near}</p></div>
      <Icon name="chevron-right" size={20} />
    </Link>
  )
}
