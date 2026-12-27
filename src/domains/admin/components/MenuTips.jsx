// 손님이 알려 준 메뉴와 가격. 틀렸거나 장난인 것만 숨긴다. 누가 적었는지는 나오지 않는다
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import { useToast } from '@/shared/ui/ToastProvider'
import { AdminApi } from '../api/admin.api'
import { count, timeLabel } from '../lib/usageFormat'
import { Card } from './UsageParts'

export default function MenuTips({ storeId = null }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const { data = [] } = useQuery({ queryKey: ['admin', 'menu-tips', storeId], queryFn: () => AdminApi.getMenuTips(storeId) })
  if (!data.length) return null
  const toggle = async (tip) => {
    setBusy(true)
    try {
      await AdminApi.hideMenuTip(tip.id, !tip.hidden)
      toast.success(tip.hidden ? '다시 보이게 했습니다.' : '손님 화면에서 숨겼습니다.')
      await Promise.all([['admin'], ['store-board']].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card title="손님이 알려 준 메뉴" sub="최근 30개. 바로 보이므로 틀렸거나 장난인 것만 숨기세요">
      <ul className="status-list">
        {data.map((tip) => (
          <li key={tip.id}>
            <div><strong>{tip.name} {count(tip.price)}원{tip.hidden && ' (숨김)'}</strong><small>{timeLabel(tip.at)}</small></div>
            {!storeId && <p className="tool-body"><Link to={`/admin/places/${tip.store_id}`}>{tip.store_name}</Link></p>}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => toggle(tip)}>{tip.hidden ? '다시 보이게 하기' : '숨기기'}</Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
