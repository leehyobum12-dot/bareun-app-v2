// supabase/functions/pass-pay/toss.ts — 토스페이먼츠 API
// https://docs.tosspayments.com/guides/v2/get-started/llms-quick-reference
const API = 'https://api.tosspayments.com/v1/payments'

export interface Payment {
  orderId: string
  totalAmount: number
  balanceAmount: number // 환불하고 남은 금액
  status: string
}
type Result = { payment?: Payment; code?: string }

export function createToss(secretKey: string) {
  const headers = { Authorization: `Basic ${btoa(`${secretKey}:`)}`, 'Content-Type': 'application/json' }

  async function call(path: string, body?: unknown, idempotencyKey?: string): Promise<Result> {
    try {
      const res = await fetch(`${API}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: idempotencyKey ? { ...headers, 'Idempotency-Key': idempotencyKey } : headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30_000),
      })
      const data = await res.json()
      return res.ok ? { payment: data } : { code: data?.code ?? String(res.status) }
    } catch (error) {
      return { code: error instanceof Error ? error.name : 'unknown' }
    }
  }

  return {
    get: (paymentKey: string) => call(`/${paymentKey}`),
    confirm: (body: { orderId: string; paymentKey: string; amount: number }) =>
      call('/confirm', body, `confirm-${body.orderId}`),
    cancel: (paymentKey: string, orderId: string, amount: number) =>
      call(`/${paymentKey}/cancel`, { cancelReason: '이용자 요청', cancelAmount: amount }, `cancel-${orderId}-${amount}`),
  }
}
