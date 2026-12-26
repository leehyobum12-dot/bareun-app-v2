import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alertText, isUrgent, KINDS, securityText, testText } from './alerts.js'

const incident = { started_at: '2026-12-23T15:45:00Z', ended_at: '2026-12-23T16:50:00Z' }
const sample = { chat_used: 121, chat_failed: 3, chat_limit: 150, db_bytes: 420 * 1024 * 1024, file_bytes: 100 * 1024 * 1024 }

test('문제는 때, 근거, 영향, 할 일을 적는다', () => {
  const text = alertText('site', 'started', { incident, check: { ok: false, ms: 420, status: 503 } })
  for (const part of ['사이트가 열리지 않아요', '12월 24일 오전 12:45', '코드 503', '손님이 앱을 열 수 없어요', '할 일']) assert.ok(text.includes(part), part)
  assert.match(alertText('data', 'started', { check: { ok: false, ms: 10000, status: 0 } }), /10\.0초 동안 답이 없음/)
  assert.match(alertText('data', 'started', { check: { ok: false, ms: 200, status: 200 } }), /내용이 비어 있음/)
})
test('횟수로 보는 문제는 숫자를 적는다', () => {
  assert.match(alertText('chat_limit', 'started', { sample }), /150개 가운데 121개 \(81%\)/)
  assert.match(alertText('storage', 'started', { sample }), /DB 84%, 올린 파일 10%/)
  assert.match(alertText('chat_failed', 'started', { sample }), /121개 가운데 3개가 실패/)
  assert.match(alertText('errors', 'started', { problems: [{ screen: 'home', uses: 12 }, { screen: 'detail', uses: 20 }, { screen: 'home', uses: 1 }] }), /33번 \(가게 상세 20번, 홈 13번\)/)
})
test('해결은 이어진 시간을 적고, 끝을 알리지 않는 것은 null', () => {
  assert.match(alertText('site', 'ended', { incident }), /1시간 5분 \(12월 24일 오전 12:45 ~ 12월 24일 오전 1:50\)/)
  assert.equal(alertText('storage', 'ended', { incident }), null)
  assert.equal(alertText('unknown', 'started'), null)
})
test('값을 읽지 못해도 글이 깨지지 않는다', () => {
  for (const kind of Object.keys(KINDS)) assert.doesNotMatch(alertText(kind, 'started'), /undefined|null|NaN/)
  assert.doesNotMatch(testText({}), /undefined|null|NaN/)
})
test('지금 움직여야 하는 문제만 울린다', () => {
  assert.deepEqual(Object.keys(KINDS).filter((kind) => isUrgent(kind, 'started')), ['site', 'data', 'login', 'errors'])
  assert.equal(isUrgent('site', 'ended'), false)
  assert.match(alertText('site', 'started'), /^🔴 \*\[지금\]/)
  assert.match(alertText('chat', 'started'), /^🟡 \*\[확인\]/)
})
test('시험 알림은 지금 상태와 예시를 나눠 보여 준다', () => {
  const at = '2026-12-23T15:40:00Z'
  const text = testText({ checks: ['site', 'data', 'login', 'chat'].map((target) => ({ target, at, ok: target !== 'chat', ms: 180 })), sample, open: [{ kind: 'chat' }] })
  for (const part of ['사이트 정상(0.2초)', 'AI 채팅 실패', 'AI 채팅이 응답하지 않아요', '실제 문제가 아니에요', '> 🔴']) assert.ok(text.includes(part), part)
})
test('보안 변화는 급한 것부터 한 글로 묶는다', () => {
  const at = '2026-12-26T05:00:00Z'
  const found = securityText([
    ...Array.from({ length: 7 }, (_, i) => ({ kind: 'member_function', name: `f${i}`, state: 'new', at })),
    { kind: 'factor', name: '내 <폰>', state: 'gone', at },
  ])
  assert.equal(found.ring, true)
  assert.equal(found.title, '인증 기기가 지워졌어요 (그 밖에 1가지)')
  for (const part of ['🔴', '내 &lt;폰&gt;', 'f4 외 2개', '12월 26일 오후 2:00', '모르는 일이면']) assert.ok(found.text.includes(part), part)
  assert.equal(securityText([{ kind: 'policy', name: 'a b', state: 'new', at }]).ring, false)
  assert.equal(securityText([]), null)
})
