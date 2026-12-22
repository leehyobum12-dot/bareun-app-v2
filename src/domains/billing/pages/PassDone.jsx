import { useEffect } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { BillingApi } from '../api/billing.api'
import { day } from '../lib/format'
import { passKey } from '../lib/usePass'
import './pass.css'

// 다시 시도해도 결과가 같은 오류. 나머지는 이미 결제됐을 수 있으므로 다시 확인하게 한다
const FINAL = ['declined', 'canceled', 'no_order', 'amount_mismatch', 'other_payment', 'bad_request']

/** 결제창에서 돌아온 화면. 여기서 승인해야 결제가 끝난다. 새로 고쳐도 두 번 결제되지 않는다 */
export default function PassDone() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const orderId = params.get('orderId')
  const paymentKey = params.get('paymentKey')
  const amount = params.get('amount')

  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['pass-confirm', orderId],
    queryFn: () => BillingApi.confirm({ orderId, paymentKey, amount }),
    enabled: Boolean(orderId && paymentKey),
    retry: false,
    staleTime: Infinity,
    refetchOnReconnect: false,
  })
  const paid = data?.status === 'paid'
  useEffect(() => {
    if (paid) queryClient.invalidateQueries({ queryKey: passKey(user.id) })
  }, [paid, queryClient, user.id])

  if (!orderId || !paymentKey) return <Navigate to="/pass" replace />

  const home = <Button size="lg" block onClick={() => navigate('/', { replace: true })}>식당 보러 가기</Button>
  let view
  if (isFetching) {
    view = <><div className="spinner" /><h1>결제를 확인하고 있어요</h1><p>잠시만 기다려 주세요. 화면을 닫지 마세요.</p></>
  } else if (paid) {
    view = (
      <>
        <span className="ps-mark"><Icon name="check" size={40} strokeWidth={3} /></span>
        <h1>이제 광고가 나오지 않아요</h1>
        <p>{day(data.endsAt)}까지 쓰실 수 있어요.<br />자동으로 다시 결제되지 않아요.</p>
        {home}
        <Button variant="soft" size="lg" block onClick={() => navigate('/mypage', { replace: true })}>결제 내역 보기</Button>
      </>
    )
  } else if (data) {
    view = <><h1>입금을 기다리고 있어요</h1><p>입금이 확인되면 광고가 사라져요.</p>{home}</>
  } else if (FINAL.includes(error?.code)) {
    view = (
      <>
        <h1>결제하지 못했어요</h1>
        <p>{error.message}</p>
        <Button size="lg" block onClick={() => navigate('/pass', { replace: true })}>다시 결제하기</Button>
      </>
    )
  } else {
    view = (
      <>
        <h1>결제 결과를 확인하지 못했어요</h1>
        <p>결제가 됐을 수도 있으니 다시 결제하지 말고 아래 버튼을 눌러 주세요. 두 번 결제되지 않아요.</p>
        <Button size="lg" block onClick={() => refetch()}>다시 확인하기</Button>
      </>
    )
  }
  return <MobileFrame as="main"><div className="ps-done" aria-live="polite">{view}</div></MobileFrame>
}
