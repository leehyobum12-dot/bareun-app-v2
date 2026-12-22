// supabase/functions/pass-pay/logic.js — 결제 처리 순서. DB와 토스페이먼츠를 밖에서 받아 시험할 수 있게 한다
import { PLANS, refundAmount } from './plans.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isOrderId = (v) => typeof v === 'string' && UUID.test(v)
const isPaymentKey = (v) => typeof v === 'string' && /^[\w-]{1,200}$/.test(v)

const reply = (status, body) => ({ status, body })
const fail = (status, error) => reply(status, { error })

/** 결제사가 알려 준 결제가 정말 이 주문의 것인지 */
const matches = (payment, order) => payment?.orderId === order.id && payment.totalAmount === order.amount

/** 결제하기를 누르면 주문을 먼저 적는다. 금액은 화면이 보낸 값이 아니라 가격표에서 가져온다 */
export async function createOrder({ db }, userId, { plan }) {
  if (!Object.hasOwn(PLANS, plan ?? '')) return fail(400, 'bad_plan')
  const { amount, days, name } = PLANS[plan]
  const id = await db.create({ userId, plan, amount, days })
  return id ? reply(200, { orderId: id, amount, orderName: `광고 없이 보기 ${name}` }) : fail(429, 'too_many_orders')
}

/**
 * 결제창을 마치고 돌아오면 승인한다. 여기서 승인해야 실제로 돈이 나간다.
 * 여러 번 불러도 한 번만 결제되고 한 번만 기간이 늘어난다.
 */
export async function confirmOrder({ db, toss }, userId, { orderId, paymentKey, amount }) {
  if (!isOrderId(orderId) || !isPaymentKey(paymentKey)) return fail(400, 'bad_request')
  const order = await db.find(orderId, userId)
  if (!order) return fail(404, 'no_order')
  if (order.status === 'paid') return reply(200, { status: 'paid', endsAt: order.ends_at })
  if (order.status === 'canceled') return fail(409, 'canceled')
  // 결제창에서 금액을 바꿔 치기한 결제는 승인하지 않는다
  if (Number(amount) !== order.amount) return fail(400, 'amount_mismatch')
  // 승인하기 전에 결제 번호를 적어 둔다. 바로 뒤에 서버가 멈춰도 어느 결제였는지 찾을 수 있다
  if (!(await db.attach(order.id, paymentKey))) return fail(409, 'other_payment')

  let { payment, code } = await toss.confirm({ orderId: order.id, paymentKey, amount: order.amount })
  // 이미 승인됐거나 응답만 못 받았을 수 있으므로, 실패로 단정하기 전에 실제 상태를 묻는다
  if (!payment) payment = (await toss.get(paymentKey)).payment
  if (payment && matches(payment, order)) {
    if (payment.status === 'DONE') return reply(200, { status: 'paid', endsAt: await db.complete(order.id) })
    if (payment.status === 'WAITING_FOR_DEPOSIT') return reply(200, { status: 'waiting' })
  }
  console.error('[pass-pay] 승인 실패', code ?? payment?.status)
  return fail(402, 'declined')
}

const isCanceled = (payment) => payment?.status === 'CANCELED' || payment?.status === 'PARTIAL_CANCELED'
const refunded = (payment) => payment.totalAmount - payment.balanceAmount

/** 바로 환불한다. 7일 안에는 전액, 그 뒤에는 남은 기간만큼이고 이용권은 끝난다 */
export async function refundOrder({ db, toss, now = Date.now }, userId, { orderId }) {
  if (!isOrderId(orderId)) return fail(400, 'bad_request')
  const order = await db.find(orderId, userId)
  if (!order) return fail(404, 'no_order')
  if (order.status === 'canceled') return reply(200, { status: 'canceled', refunded: order.refunded_amount })
  const amount = refundAmount(order, now())
  if (!amount) return fail(409, 'nothing_to_refund')

  // 지난번에 환불은 됐는데 응답을 못 받았을 수 있다. 날이 바뀌면 금액이 달라져 또 환불될 수 있으므로 먼저 확인한다
  let { payment, code } = await toss.get(order.payment_key)
  if (payment?.orderId !== order.id) return fail(502, 'refund_failed')
  if (!isCanceled(payment)) {
    ;({ payment, code } = await toss.cancel(order.payment_key, order.id, amount))
    if (!payment) payment = (await toss.get(order.payment_key)).payment
  }
  if (!isCanceled(payment)) {
    console.error('[pass-pay] 환불 실패', code ?? payment?.status)
    return fail(502, 'refund_failed')
  }
  await db.cancel(order.id, refunded(payment))
  return reply(200, { status: 'canceled', refunded: refunded(payment) })
}

/**
 * 토스페이먼츠가 보내는 알림. 누구나 이 주소로 거짓 알림을 보낼 수 있으므로 내용은 믿지 않고,
 * 우리 주문이 맞을 때만 결제사에 직접 상태를 물어 그 답으로 처리한다.
 */
export async function handleWebhook({ db, toss }, { data }) {
  const ok = reply(200, { ok: true })
  if (!isOrderId(data?.orderId) || !isPaymentKey(data?.paymentKey)) return ok
  const order = await db.find(data.orderId)
  if (!order || (order.payment_key && order.payment_key !== data.paymentKey)) return ok

  const { payment } = await toss.get(data.paymentKey)
  if (!payment) return fail(502, 'lookup_failed') // 실패로 답하면 결제사가 나중에 다시 보낸다
  if (!matches(payment, order)) return ok
  if (payment.status === 'DONE') {
    if (await db.attach(order.id, data.paymentKey)) await db.complete(order.id)
  } else if (isCanceled(payment)) {
    // 상점관리자에서 직접 환불한 경우. 남은 기간만큼 일부만 돌려줬어도 이용은 끝난다
    await db.cancel(order.id, refunded(payment))
  }
  return ok
}
