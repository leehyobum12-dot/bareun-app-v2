import { useEffect, useRef, useState } from 'react'
import { ANONYMOUS, loadTossPayments } from '@tosspayments/tosspayments-sdk'
import Button from '@/shared/ui/Button'
import { useToast } from '@/shared/ui/ToastProvider'
import { AppError } from '@/core/lib/api'
import { TOSS_CLIENT_KEY } from '@/core/config/env'
import { BillingApi } from '../api/billing.api'
import { won } from '../lib/format'

/**
 * 토스페이먼츠 주문서형 결제. 카드 정보는 토스페이먼츠 화면에만 적고 우리 앱을 거치지 않는다.
 * 카드를 저장하지 않으므로 회원 번호 대신 ANONYMOUS를 보낸다.
 */
export default function Checkout({ plan, amount }) {
  const toast = useToast()
  const widgets = useRef(null)
  const [state, setState] = useState('loading') // loading | ready | error
  const [attempt, setAttempt] = useState(0)
  const [agreed, setAgreed] = useState(true) // 동의하지 않았다고 알려 줄 때만 막는다. 처음 상태는 알려 주지 않을 수 있다
  const [paying, setPaying] = useState(false)
  const amountRef = useRef(amount)
  amountRef.current = amount

  useEffect(() => {
    let closed = false
    let parts = []
    setState('loading')
    ;(async () => {
      const toss = await loadTossPayments(TOSS_CLIENT_KEY)
      if (closed) return
      const w = toss.widgets({ customerKey: ANONYMOUS })
      await w.setAmount({ currency: 'KRW', value: amountRef.current })
      if (closed) return
      parts = await Promise.all([
        w.renderPaymentMethods({ selector: '#ps-methods' }),
        w.renderAgreement({ selector: '#ps-agreement' }),
      ])
      if (closed) return parts.forEach((p) => p.destroy())
      parts[1].on('agreementStatusChange', (s) => setAgreed(s.agreedRequiredTerms))
      widgets.current = w
      await w.setAmount({ currency: 'KRW', value: amountRef.current }) // 그리는 동안 이용권을 바꿨을 수 있다
      if (!closed) setState('ready')
    })().catch((e) => {
      console.error('[Checkout] 결제 화면을 열지 못함:', e)
      if (!closed) setState('error')
    })
    return () => {
      closed = true
      widgets.current = null
      parts.forEach((p) => p.destroy())
    }
  }, [attempt])

  useEffect(() => {
    widgets.current?.setAmount({ currency: 'KRW', value: amount }).catch(() => setState('error'))
  }, [amount])

  const pay = async () => {
    if (paying) return
    setPaying(true)
    try {
      const order = await BillingApi.createOrder(plan)
      // 화면을 연 사이 가격이 바뀌었다면 보고 있던 금액과 다르게 결제되지 않게 멈춘다
      if (order.amount !== amount) throw new AppError('가격이 바뀌었어요. 화면을 새로 열어 확인해 주세요.')
      await widgets.current.requestPayment({
        orderId: order.orderId,
        orderName: order.orderName,
        successUrl: `${window.location.origin}/pass/done`,
        failUrl: `${window.location.origin}/pass`,
      })
    } catch (e) {
      if (e?.code !== 'USER_CANCEL') toast.error(e instanceof AppError ? e.message : '결제를 시작하지 못했어요. 결제 수단을 확인하고 다시 시도해 주세요.')
    } finally {
      setPaying(false)
    }
  }

  return (
    <section className="card ps-checkout" aria-label="결제">
      {state === 'loading' && <div className="ps-wait" role="status"><div className="spinner" /><p>결제 화면을 불러오는 중이에요</p></div>}
      {state === 'error' && (
        <div className="ps-wait" role="alert">
          <p>결제 화면을 불러오지 못했어요.<br />인터넷 연결을 확인하고 다시 시도해 주세요.</p>
          <Button variant="ghost" onClick={() => setAttempt((n) => n + 1)}>다시 시도</Button>
        </div>
      )}
      <div key={attempt} hidden={state === 'error'}>
        <div id="ps-methods" />
        <div id="ps-agreement" />
      </div>
      {state === 'ready' && (
        <div className="ps-pay">
          <Button size="lg" block onClick={pay} disabled={!agreed || paying}>
            {paying ? '결제창을 여는 중…' : `${won(amount)} 결제하기`}
          </Button>
          <p>미성년자가 보호자 동의 없이 결제하면 본인이나 보호자가 취소할 수 있습니다.</p>
          {!agreed && <p>위의 필수 약관에 동의하면 결제할 수 있어요.</p>}
        </div>
      )}
    </section>
  )
}
