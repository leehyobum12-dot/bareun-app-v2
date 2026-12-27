import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { CHORES, dailyText } from './daily.js'
import { SECURITY } from './alerts.js'

const now = new Date('2026-12-25T00:01:00Z')
const none = { n: 0, since: null }
const done = Object.fromEntries(Object.keys(CHORES).map((key) => [key, '2026-12-24T03:00:00Z']))
const quiet = {
  todo: { rights: none, reviews: none, inquiries: none, reports: none, local: none, incidents: none, off: [], chores: done },
  new_members: 0, visitors: null, chat: null, incidents: [],
}

test('처리할 일이 없으면 짧고 울리지 않는다', () => {
  const { text, ring } = dailyText(quiet, now)
  assert.equal(ring, false)
  assert.equal(text, '☀️ *12월 25일 금요일 아침 요약*\n\n*처리할 일이 없어요*\n\n*어제*\n• 새 회원 0명, AI 질문 0개\n• 서비스 문제 없음')
})
test('처리할 일은 급한 순서로 적고 울린다', () => {
  const { text, ring } = dailyText({
    todo: { ...quiet.todo, inquiries: { n: 3, since: '2026-12-22T00:00:00Z' }, rights: { n: 1, since: '2026-12-24T20:00:00Z' }, off: ['chat'] },
    new_members: 2, visitors: 1234, chat: { used: 40, failed: 3 },
    incidents: [
      { kind: 'login', started_at: '2026-12-24T10:00:00Z', ended_at: '2026-12-24T10:25:00Z' },
      { kind: 'storage', started_at: '2026-12-24T21:01:00Z', ended_at: null },
    ],
  }, now)
  assert.equal(ring, true)
  for (const part of ['처리할 일 4가지', '문의> 3건, 3일째 기다림', '신고> 1건\n', '꺼 둔 기능: AI 채팅', '80%를 썼어요> (3시간째)',
    '이용자 1,234명, 새 회원 2명, AI 질문 40개 (3개 실패)', '응답하지 않아요 (25분 뒤 풀림)']) assert.ok(text.includes(part), part)
  assert.ok(text.indexOf('권리 침해') < text.indexOf('문의>'))
  assert.doesNotMatch(text, /undefined|null|NaN/)
})
const watch = {
  stores: { shown: 24853, before: 24733, before_day: '2026-12-24', dropped: false },
  sources: [{ key: 'certs', name: '인증 식당 명단', help: '수집하는 PC가 켜져 있는지 보세요', at: '2026-12-22T00:00:00Z', max_days: 10, late: false }],
  jobs: [{ key: 'monitor', name: '5분마다 서비스 점검', at: '2026-12-25T00:00:00Z', state: 'ok' }, { key: 'x', name: 'x', at: null, state: 'new' }],
  behaviour: [{ key: 'visitors', name: '이용자', unit: '명', days: 3, yesterday: 5, usual: null, state: 'collecting' }],
}
test('살펴본 것이 평소와 같으면 식당 수가 바뀐 것만 적고 울리지 않는다', () => {
  const { text, ring } = dailyText({ ...quiet, watch }, now)
  assert.equal(ring, false)
  assert.match(text, /처리할 일이 없어요[^]*식당 24,853곳 \(120곳 늘어남\)/)
  assert.doesNotMatch(text, /오래된 자료|자동 작업|undefined|null|NaN/)
})
test('평소와 다른 것은 처리할 일에 적고 울린다', () => {
  const { text, ring } = dailyText({
    ...quiet,
    watch: {
      stores: { ...watch.stores, shown: 24000, dropped: true },
      sources: [{ ...watch.sources[0], at: '2026-12-12T12:00:00Z', late: true }],
      jobs: [{ key: 'a', name: '도매 시세 받기', at: null, state: 'failed' }, { key: 'b', name: '아침 요약 보내기', at: null, state: 'stopped' }, { key: 'pc-collect', name: 'PC 식당 수집', at: null, state: 'failed', note: '실패: 안심식당' }],
      behaviour: [{ key: 'visitors', name: '이용자', unit: '명', days: 14, yesterday: 19, usual: 40, state: 'low' }],
    },
  }, now)
  assert.equal(ring, true)
  for (const part of ['처리할 일 6가지', '줄었어요> (24,733곳 → 24,000곳)', '도매 시세 받기> (마지막 실행 실패)', '아침 요약 보내기> (멈춤)', 'PC 식당 수집> (실패: 안심식당)',
    '인증 식당 명단> (12일 전 자료, 수집하는', '평소 40명 → 어제 19명']) assert.ok(text.includes(part), part)
  assert.doesNotMatch(text, /줄어듦|undefined|null|NaN/)
})
test('정기 점검은 한 적이 없거나 날이 지나면 적는다', () => {
  const chores = { ...done, stores: '2026-12-17T00:00:00Z' }
  delete chores.policy
  const { text, ring } = dailyText({ ...quiet, todo: { ...quiet.todo, chores } }, now)
  assert.match(text, /식당 정보 채우기, 처리방침 확인 \(/)
  assert.equal(ring, false)
})
test('정기 점검의 이름과 날짜가 관리자 화면과 같다', () => {
  const source = readFileSync(new URL('../../../src/domains/admin/lib/toolNames.js', import.meta.url), 'utf8')
  const screen = [...source.matchAll(/key: '(\w+)', days: (\d+), name: '([^']+)'/g)].map(([, key, days, name]) => [key, [name, Number(days)]])
  assert.deepEqual(Object.fromEntries(screen), CHORES)
})
test('보안 변화의 제목이 관리자 화면과 같다', () => {
  const source = readFileSync(new URL('../../../src/domains/admin/lib/toolNames.js', import.meta.url), 'utf8').split('SECURITY_KINDS = {')[1].split('\n}')[0]
  const screen = [...source.matchAll(/(\w+): \['([^']+)', '[^']*'(?:, '([^']+)')?\]/g)].map(([, kind, title, gone]) => [kind, title, gone])
  assert.deepEqual(screen, Object.entries(SECURITY).map(([kind, k]) => [kind, k.title, k.gone]))
})
