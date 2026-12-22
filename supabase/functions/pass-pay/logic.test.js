// 실행: deno test supabase/functions/pass-pay/  (네트워크와 키가 필요 없다)
import assert from 'node:assert/strict'
import { confirmOrder, createOrder, handleWebhook, refundOrder } from './logic.js'
import { PLANS } from './plans.js'

const ID = '3f0c1d52-6a51-4a55-9c1e-0d1f5a3f7b10'
const NOW = Date.parse('2027-01-10T00:00:00Z')
console.error = () => {}

function setup({ order = {}, payment = {}, confirm = 'ok', get = 'ok', cancel = 'ok' } = {}) {
  const row = { id: ID, userId: 'me', status: 'ready', amount: 9900, payment_key: null, paid_at: null, ends_at: null, ...order }
  const pay = { orderId: ID, totalAmount: 9900, status: 'DONE', ...payment }
  const calls = []
  const answer = (name, mode) => (calls.push(name), mode === 'ok' ? { payment: pay } : { code: mode })
  return {
    row, calls,
    deps: {
      now: () => NOW,
      db: {
        create: async (o) => (calls.push(o), ID),
        find: async (id, userId) => (id === ID && (!userId || userId === row.userId) ? { ...row } : null),
        attach: async (_, key) => (row.payment_key && row.payment_key !== key ? false : (row.payment_key = key, true)),
        complete: async () => (calls.push('complete'), row.status = 'paid', row.ends_at = 'END'),
        cancel: async () => { calls.push('cancel-order'); row.status = 'canceled' },
      },
      toss: {
        confirm: async (b) => (calls.push(b), answer('confirm', confirm)),
        get: async () => answer('get', get),
        cancel: async () => { if (cancel === 'ok') pay.status = 'CANCELED'; return answer('cancel', cancel) },
      },
    },
  }
}
const paid = { status: 'paid', payment_key: 'k', paid_at: '2027-01-08T00:00:00Z', ends_at: 'END' }
const good = { orderId: ID, paymentKey: 'k', amount: '9900' }

Deno.test('주문 금액은 화면이 보낸 값이 아니라 가격표에서 온다', async () => {
  const t = setup()
  const r = await createOrder(t.deps, 'me', { plan: 'year', amount: 1 })
  assert.equal(r.body.amount, PLANS.year.amount)
  assert.equal(t.calls[0].amount, PLANS.year.amount)
  for (const plan of ['toString', '__proto__', undefined, 'free']) assert.equal((await createOrder(t.deps, 'me', { plan })).status, 400)
})

Deno.test('정상 승인', async () => {
  const t = setup()
  assert.deepEqual(await confirmOrder(t.deps, 'me', good), { status: 200, body: { status: 'paid', endsAt: 'END' } })
})

Deno.test('금액이 다르거나 남의 주문이면 결제사를 부르지 않는다', async () => {
  const t = setup()
  assert.equal((await confirmOrder(t.deps, 'me', { ...good, amount: '100' })).status, 400)
  assert.equal((await confirmOrder(t.deps, 'other', good)).status, 404)
  assert.equal((await confirmOrder(t.deps, 'me', { ...good, paymentKey: '../x' })).status, 400)
  assert.deepEqual(t.calls, [])
})

Deno.test('완료 화면을 새로 고쳐도 다시 승인하지 않는다', async () => {
  const t = setup({ order: paid })
  assert.equal((await confirmOrder(t.deps, 'me', good)).body.status, 'paid')
  assert.deepEqual(t.calls, [])
})

Deno.test('승인 응답을 못 받아도 실제로 결제됐으면 완료한다', async () => {
  const t = setup({ confirm: 'TimeoutError' })
  assert.equal((await confirmOrder(t.deps, 'me', good)).body.status, 'paid')
})

Deno.test('카드 거절, 다른 주문의 결제, 금액이 다른 결제는 완료하지 않는다', async () => {
  for (const o of [
    { confirm: 'REJECT_CARD_PAYMENT', payment: { status: 'ABORTED' } },
    { payment: { orderId: 'x' } }, { payment: { totalAmount: 100 } }, { confirm: 'x', get: 'x' },
  ]) {
    const t = setup(o)
    assert.equal((await confirmOrder(t.deps, 'me', good)).status, 402)
    assert.ok(!t.calls.includes('complete'))
  }
})

Deno.test('환불은 7일 안의 내 결제만', async () => {
  assert.equal((await refundOrder(setup({ order: paid }).deps, 'me', { orderId: ID })).body.status, 'canceled')
  assert.equal((await refundOrder(setup({ order: paid }).deps, 'other', { orderId: ID })).status, 404)
  assert.equal((await refundOrder(setup({ order: { ...paid, paid_at: '2027-01-02T00:00:00Z' } }).deps, 'me', { orderId: ID })).status, 409)
  const t = setup({ order: paid, cancel: 'FAILED' })
  assert.equal((await refundOrder(t.deps, 'me', { orderId: ID })).status, 502)
  assert.equal(t.row.status, 'paid')
})

Deno.test('알림은 내용을 믿지 않고 결제사에 다시 묻는다', async () => {
  const hook = (o, data = {}) => {
    const t = setup(o)
    return handleWebhook(t.deps, { data: { orderId: ID, paymentKey: 'k', status: 'DONE', ...data } }).then((r) => ({ ...t, r }))
  }
  assert.equal((await hook({ payment: { status: 'IN_PROGRESS' } })).row.status, 'ready') // 거짓 완료 알림
  assert.equal((await hook()).row.status, 'paid')
  assert.equal((await hook({ order: paid, payment: { status: 'PARTIAL_CANCELED' } })).row.status, 'canceled')
  assert.deepEqual((await hook({ order: paid }, { paymentKey: 'other' })).calls, [])
  assert.deepEqual((await hook({}, { orderId: 'x' })).calls, [])
  assert.equal((await hook({ get: 'x' })).r.status, 502)
})
