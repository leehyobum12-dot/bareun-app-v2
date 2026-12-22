import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import Icon from '@/shared/ui/Icon'
import { PLANS, refundAmount } from '../../../../supabase/functions/pass-pay/plans.js'
import { BillingApi } from '../api/billing.api'
import { CAN_SELL } from '../config'
import { day, won } from '../lib/format'
import { activeUntil, passKey, usePassOrders } from '../lib/usePass'
import '../pages/pass.css'

/** 마이페이지의 이용권 칸: 언제까지인지, 결제 내역, 환불 */
export default function PassSection() {
  const { user } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { data: orders, isError, refetch } = usePassOrders()
  const [refunding, setRefunding] = useState(null)
  const until = activeUntil(orders)

  // 팔지 않는 동안에는 산 적이 있는 사람에게만 보인다
  if (!CAN_SELL && !orders?.length) return null

  const refund = async (order) => {
    if (refunding) return
    const back = refundAmount(order)
    const why = back < order.amount ? ' (쓴 날수만큼 뺀 금액)' : ''
    if (!window.confirm(`${won(back)}을 환불할까요?${why}\n환불하면 이 이용권은 바로 끝나고 광고가 다시 보여요.`)) return
    setRefunding(order.id)
    try {
      const { refunded } = await BillingApi.refund(order.id)
      toast.success(`${won(refunded)}을 환불했어요. 카드사에 따라 며칠 뒤에 반영돼요.`)
    } catch (e) {
      toast.error(e.message)
    } finally {
      await queryClient.invalidateQueries({ queryKey: passKey(user.id) })
      setRefunding(null)
    }
  }

  return (
    <section className="card mp-section reveal" style={{ '--d': '80ms' }}>
      <div className="mp-section-head">
        <strong><Icon name="shield" size={20} />광고 없이 보기</strong>
        {/* 새 문서로 연다: 앞 화면에서 실행된 광고 코드가 결제 화면에 남지 않는다 */}
        {CAN_SELL && orders && <a className="mp-edit ps-link" href="/pass">{until ? '기간 늘리기' : '이용권 보기'}</a>}
      </div>
      {isError ? (
        <div className="mp-noti-error">
          <p className="mp-empty">이용권을 불러오지 못했어요.</p>
          <button className="mp-edit" onClick={() => refetch()}>다시 시도</button>
        </div>
      ) : (
        <p className={until ? 'ps-until' : 'mp-empty'}>
          {!orders ? '이용권을 확인하는 중이에요.' : until ? `${day(until)}까지 광고가 나오지 않아요.` : '이용권을 사면 광고 없이 식당만 볼 수 있어요.'}
        </p>
      )}
      {orders?.length > 0 && (
        <ul className="ps-orders">
          {orders.map((o) => (
            <li key={o.id}>
              <div>
                <strong>{PLANS[o.plan]?.name ?? '이용권'} {won(o.amount)}</strong>
                <small>{day(o.paid_at)} 결제{o.status === 'canceled' && ' · 환불함'}{o.refunded_amount > 0 && ` ${won(o.refunded_amount)}`}</small>
                <small className="ps-no">주문번호 {o.id}</small>
              </div>
              {refundAmount(o) > 0 && (
                <button className="mp-edit" onClick={() => refund(o)} disabled={Boolean(refunding)}>
                  {refunding === o.id ? '환불 중…' : '환불'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
