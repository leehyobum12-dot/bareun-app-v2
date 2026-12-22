import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { PASS_ENABLED } from '../config'
import { BillingApi } from '../api/billing.api'

export const passKey = (userId) => ['pass', userId]

/** 이용이 끝나는 시각. 쓰고 있는 이용권이 없으면 null */
export function activeUntil(orders) {
  const ends = (orders ?? []).filter((o) => o.status === 'paid').map((o) => Date.parse(o.ends_at))
  const last = Math.max(0, ...ends)
  return last > Date.now() ? new Date(last) : null
}

export function usePassOrders() {
  const { user } = useAuth()
  return useQuery({
    queryKey: passKey(user?.id),
    queryFn: () => BillingApi.orders(user.id),
    enabled: PASS_ENABLED && Boolean(user),
  })
}

/**
 * 광고를 빼야 하는 사람인지. 광고 코드는 ready이고 adFree가 아닐 때만 부른다.
 * 이용권을 확인하는 중이거나 확인에 실패하면 ready가 false라, 돈을 낸 사람에게 광고가 뜨지 않는다.
 */
export function useAdFree() {
  const { user, loading } = useAuth()
  const { data } = usePassOrders()
  if (loading) return { adFree: false, ready: false }
  if (!user || !PASS_ENABLED) return { adFree: false, ready: true }
  return { adFree: Boolean(activeUntil(data)), ready: Boolean(data) }
}
