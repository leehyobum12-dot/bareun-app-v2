// domains/billing/api/billing.api.js — 광고 제거 이용권 (결제는 pass-pay 함수 경유)
import { supabase } from '@/core/lib/supabase'
import { refundAmount } from '../../../../supabase/functions/pass-pay/plans.js'
import { AppError, from, run } from '@/core/lib/api'

const MESSAGES = {
  unauthorized: '로그인이 만료되었어요. 다시 로그인해 주세요.',
  too_many_orders: '결제를 너무 여러 번 시도했어요. 내일 다시 시도해 주세요.',
  not_ready: '지금은 결제를 준비하고 있어요. 잠시 후 다시 시도해 주세요.',
  declined: '결제가 승인되지 않았어요. 돈은 빠져나가지 않았어요. 다른 카드로 다시 시도해 주세요.',
  canceled: '이미 환불된 결제예요.',
  no_order: '결제 정보를 찾지 못했어요. 결제한 계정으로 로그인했는지 확인해 주세요.',
  nothing_to_refund: '기간이 끝나 환불할 금액이 없어요.',
  refund_failed: '환불하지 못했어요. 잠시 후 다시 시도하거나 이메일로 문의해 주세요.',
}

async function call(body, fallback) {
  const { data, error } = await supabase.functions.invoke('pass-pay', { body })
  if (!error) return data
  const code = (await error.context?.json?.().catch(() => null))?.error
  const appError = new AppError(MESSAGES[code] ?? fallback, error)
  appError.code = code
  throw appError
}

export const BillingApi = {
  async orders(userId) {
    const { data } = await run(
      from('pass_orders').select('id, plan, amount, days, status, paid_at, starts_at, ends_at, refunded_amount')
        .eq('user_id', userId).in('status', ['paid', 'canceled']).order('paid_at', { ascending: false }).limit(50),
      '이용권을 불러오지 못했어요.'
    )
    return data ?? []
  },
  createOrder: (plan) => call({ action: 'order', plan }, '결제를 시작하지 못했어요. 잠시 후 다시 시도해 주세요.'),
  confirm: ({ orderId, paymentKey, amount }) =>
    call({ action: 'confirm', orderId, paymentKey, amount }, '결제 결과를 확인하지 못했어요.'),
  refund: (orderId) => call({ action: 'refund', orderId }, '환불하지 못했어요. 잠시 후 다시 시도해 주세요.'),

  /** 탈퇴하기 전에 돌려줄 이용권과 금액 */
  async refundable(userId) {
    const orders = (await BillingApi.orders(userId)).filter((o) => refundAmount(o) > 0)
    return { ids: orders.map((o) => o.id), total: orders.reduce((sum, o) => sum + refundAmount(o), 0) }
  },
}
