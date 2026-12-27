// 문제 예측의 판단. 실행: node --test src/domains/admin/lib/risks.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { askText, DB_LIMIT, findRisks, forecast, SITUATIONS, trafficAt, VISIT_STEPS } from './risks.js'

const MB = 1024 * 1024
const NOW = Date.parse('2026-12-27T09:30:00Z')
const days = (sizes, more) => sizes.map((mb, i) => ({ day: `2026-12-${String(28 - sizes.length + i).padStart(2, '0')}`, db: mb * MB, files: 200 * MB, chat: 5, chat_limit: 150, ...more }))
const data = (more) => ({
  days: days([100, 100, 100, 100, 100]), tables: [], started_at: '2026-12-01T00:00:00Z', connections: 12, max_connections: 60,
  slow: [{ name: 'restaurants', role: 'anon', calls: 100, usual_ms: 20, worst_ms: 300 }], visits: 0, visit_days: 0, ...more,
})
const find = (key, more, options) => findRisks(data(more), { now: NOW, ...options }).find((r) => r.key === key)

test('늘어난 빠르기로 며칠 뒤 차는지 센다', () => {
  const f = forecast(days([102, 129, 147, 186]), 'db', DB_LIMIT)
  assert.equal(Math.round(f.perDay / MB), 28)
  assert.equal(f.left, 11)
})

test('기록이 짧거나 늘지 않으면 날짜를 지어내지 않는다', () => {
  assert.equal(forecast([], 'db', DB_LIMIT), null)
  assert.equal(forecast(days([100, 200]), 'db', DB_LIMIT).left, null)
  assert.equal(forecast(days([200, 190, 180, 170]), 'db', DB_LIMIT).left, null)
  assert.equal(forecast(days([510, 505, 502, 501]), 'db', DB_LIMIT).left, 0)
})

test('곧 차는 저장 공간은 급하고, 늘지 않으면 여유 있다', () => {
  assert.equal(find('db', { days: days([102, 129, 147, 186]) }).level, 'bad')
  assert.match(find('db', { days: days([102, 129, 147, 186]) }).near, /약 11일 뒤/)
  assert.equal(find('db', { days: days([100, 105, 110, 120]) }).level, 'warn')
  assert.equal(find('db').level, 'good')
  assert.equal(find('db', { days: days([420, 420, 420, 420]) }).level, 'bad')
  assert.equal(find('db', { days: [] }), undefined)
})

test('DB가 최근에 다시 켜졌으면 알린다', () => {
  assert.equal(find('restart', { started_at: '2026-12-27T04:57:18Z' }).level, 'warn')
  assert.equal(find('restart').level, 'good')
})

test('느린 요청은 그 사람의 제한 시간과 견준다', () => {
  const slow = (role, usual_ms, worst_ms) => ({ slow: [{ name: 'local_list', role, calls: 9, usual_ms, worst_ms }] })
  assert.equal(find('slow', slow('anon', 2200, 2900)).level, 'bad')
  assert.equal(find('slow', slow('authenticated', 2200, 2900)).level, 'good')
  assert.equal(find('slow', slow('anon', 20, 1847)).level, 'warn')
  assert.match(find('slow', slow('anon', 20, 1847)).near, /동네 손맛 목록\(비회원\)의 1\.8초예요.*62%/)
  assert.equal(find('slow', { slow: null }).level, 'none')
  assert.equal(find('slow', { slow: [] }).level, 'none')
})

test('방문은 하루 평균으로 가장 먼저 닿는 한도와 견준다', () => {
  assert.equal(find('visits').level, 'none')
  assert.equal(find('visits', { visits: 700, visit_days: 7 }).level, 'good')
  assert.equal(find('visits', { visits: 3000, visit_days: 3 }).level, 'bad')
  assert.match(find('visits', { visits: 3000, visit_days: 3 }).near, /약 1,000회/)
  assert.doesNotMatch(find('visits', { visits: 3000, visit_days: 3 }, { onCloudflare: true }).near, /Vercel/)
})

test('방문 기록이 하루 한도에 닿으면 첫날이어도 알린다', () => {
  const r = find('visits', { day_visits: 3000 })
  assert.equal(r.level, 'bad')
  assert.match(r.facts[0], /3,000건에 닿았어요/)
  assert.equal(r.facts.length, 2)
  assert.equal(find('visits', { day_visits: 100 }).facts.length, 1)
})

test('급한 것부터 나온다', () => {
  const levels = findRisks(data({ days: days([102, 129, 147, 186]), started_at: '2026-12-27T04:57:18Z' }), { now: NOW }).map((r) => r.level)
  assert.deepEqual(levels, ['bad', 'warn', 'none', 'good', 'good', 'good', 'good'])
})

test('손님이 늘수록 더 많은 한도를 넘고, 옮긴 뒤에는 Vercel이 빠진다', () => {
  const over = VISIT_STEPS.map((n) => trafficAt(n).filter((r) => r.share > 1).length)
  assert.deepEqual(over, [0, 0, 0, 2, 4, 4])
  const [first] = trafficAt(3000)
  assert.equal(first.key, 'vercel')
  assert.equal(first.lasts, 12)
  assert.ok(trafficAt(3000, { onCloudflare: true }).every((r) => r.key !== 'vercel'))
})

test('복사할 글에 문제와 지금 숫자가 모두 들어간다', () => {
  const risk = find('db', { days: days([102, 129, 147, 186]), tables: [{ name: 'restaurants', bytes: 80 * MB }] })
  const text = askText(risk)
  for (const part of [risk.name, risk.near, '식당 정보 80MB', risk.effect]) assert.ok(text.includes(part), part)
})

test('모든 문제와 상황에 할 일과 갈 곳이 있다', () => {
  for (const r of findRisks(data(), { now: NOW })) assert.ok(r.todo.length && r.links.length && r.effect, r.key)
  for (const s of SITUATIONS) assert.ok(s.now.length && s.before.length && s.links.length && s.sign, s.key)
})
