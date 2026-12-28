// 관리자
import { ago, confirmBox, expect, ME, test } from './app.js'

const DEVICES = [{ id: 'f1', friendly_name: '내 휴대폰', factor_type: 'totp', status: 'verified', created_at: ago(500) }]
const PHONE = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/159.0.0.0 Mobile Safari/537.36'
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36'

test.beforeEach(async ({ db, signIn }) => {
  await signIn({ user_type: 'admin' }, { aal: 'aal2', factors: DEVICES })
  let sessions = [
    { id: 's1', device: PC, ip: '203.0.113.7', since: ago(5), seen: ago(0), verified: true, current: true },
    { id: 's2', device: PHONE, ip: '203.0.113.9', since: ago(30), seen: ago(3), verified: false, current: false },
  ]
  Object.assign(db.rpc, {
    admin_ping: () => true,
    admin_todo: () => ({ security: { n: 0 }, incidents: { n: 0 }, rights: { n: 0 }, inquiries: { n: 0 }, reports: { n: 0 }, reviews: { n: 1, oldest: ago(3) }, local: { n: 0 }, off: [], chores: {}, checks: {} }),
    admin_security: () => ({ items: [], swept_at: ago(0) }),
    admin_sessions: () => sessions,
    admin_end_session: ({ p_id }) => { sessions = sessions.filter((s) => s.id !== p_id); return true },
    admin_docs_to_clear: () => [],
    monitor_report: () => ({ incidents: [] }),
  })
})

test('인증 번호를 넣지 않으면 열리지 않는다', async ({ page, db }) => {
  db.rpc.admin_ping = () => false
  await page.goto('/admin/security')
  await expect(page.locator('.gate-code')).toBeVisible()
  await expect(page.getByText('로그인한 곳')).toHaveCount(0)
})

test('로그인한 곳을 보고 하나를 로그아웃시킨다', async ({ page, db }) => {
  await page.goto('/admin/security')
  const list = page.locator('section, .card').filter({ has: page.getByRole('heading', { name: '로그인한 곳' }) }).last()
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list.getByRole('listitem').first()).toContainText('지금 쓰는 기기')
  await list.getByRole('button', { name: 'Android · Chrome 로그아웃' }).click()
  await confirmBox(page).getByRole('button', { name: '로그아웃' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(1)
  expect(db.called('admin_end_session')).toEqual([{ p_id: 's2' }])
})

test('로그인한 곳을 불러오지 못해도 모두 로그아웃은 쓸 수 있다', async ({ page, db }) => {
  db.fail.add('admin_sessions')
  await page.goto('/admin/security')
  await expect(page.getByText('로그인한 곳을 불러오지 못했어요.')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: '다른 기기 모두 로그아웃' })).toBeEnabled()
})

test('서류를 심사하고 승인한다', async ({ page, db }) => {
  let waiting = [{
    id: 'v1', restaurant_id: 2, owner_id: ME, status: 'pending', biz_reg_number: '123-45-67890', biz_reg_url: 'x/biz.png', cert_paths: {}, requested_info: null,
    created_at: ago(3), updated_at: ago(3), restaurants: db.tables.restaurants[1],
  }]
  Object.assign(db.rpc, {
    admin_reviews: () => waiting,
    admin_review_checks: () => ({
      owner_name: '홍길동', opened_on: '2020-01-02', nts_result: 'match', nts_checked_at: ago(1), phones: [], phone_number: '064-123-4567', phone_from: '공공데이터', phone_checked_at: ago(1),
      has_certs: false, unlisted: [], cert_from: null, cert_checked_at: null, list: [], same_number: [], missing: [],
    }),
    admin_insights: () => ({ reviews: { pending: 1, approved: 0, rejected: 0, drafts: 0, avg_seconds: 0, oldest_seconds: 3 * 3600 } }),
    approve_restaurant: () => { waiting = []; return null },
  })
  await page.goto('/admin/reviews')
  await expect(page.getByText('애월갈치').first()).toBeVisible()
  await page.getByRole('textbox', { name: '심사 신청 찾기' }).fill('없는 가게')
  await expect(page.getByText('맞는 신청이 없어요')).toBeVisible()
  await page.getByRole('textbox', { name: '심사 신청 찾기' }).fill('1234567890')
  await page.getByRole('button', { name: '승인하기' }).click()
  await confirmBox(page).getByRole('button').last().click()
  await expect(page.getByText('승인 처리되었습니다').first()).toBeVisible()
  expect(db.called('approve_restaurant')[0]).toMatchObject({ p_verification_id: 'v1' })
})

test('회원을 찾아 글쓰기를 멈춘다', async ({ page, db }) => {
  let member = { id: 'u1', nickname: '광고왕', email: 'ad@example.com', provider: 'kakao', user_type: 'user', created_at: ago(100), last_sign_in_at: ago(1), reason: null, until: null, blocked: false, reports: 4, picks: 2, tips: 0, stores: 0 }
  Object.assign(db.rpc, {
    admin_members: () => ({ total: 1, size: 20, rows: [member] }),
    admin_block_member: ({ p_reason }) => { member = { ...member, blocked: true, reason: p_reason }; return null },
    admin_unblock_member: () => { member = { ...member, blocked: false }; return true },
  })
  await page.goto('/admin/members')
  await expect(page.getByText('광고왕')).toBeVisible()
  await page.getByRole('button', { name: '멈추기', exact: true }).click()
  await page.getByRole('textbox', { name: '사유' }).fill('광고 글을 올림')
  await page.getByRole('dialog').getByRole('button', { name: '멈추기' }).click()
  await expect(page.getByText('풀 때까지 멈춤', { exact: false }).or(page.getByText('광고 글을 올림', { exact: false })).first()).toBeVisible()
  expect(db.called('admin_block_member')).toEqual([{ p_user: 'u1', p_reason: '광고 글을 올림', p_days: 7 }])
  await page.getByRole('button', { name: '풀기' }).click()
  await confirmBox(page).getByRole('button', { name: '풀기' }).click()
  await expect(page.getByRole('button', { name: '멈추기', exact: true })).toBeVisible()
})

test('신고를 종류로 고르고 같은 식당끼리 모아 본다', async ({ page, db }) => {
  const report = { id: 1, kind: 'report', reason: 'closed', body: '문을 닫았어요', contact: null, status: 'open', reply: null, created_at: ago(2), restaurant_id: 2, store_name: '애월갈치', is_closed: false, store_phone: null, nickname: '손님', same_store: 3 }
  Object.assign(db.rpc, { admin_feedback: () => [report], admin_menu_tips: () => [], admin_closed_evidence: () => ({ rows: [] }) })
  await page.goto('/admin/feedback')
  await page.getByRole('button', { name: '이 식당 3건 모아 보기' }).click()
  await expect(page.getByRole('button', { name: '애월갈치만 보는 중 · 해제' })).toBeVisible()
  await page.getByRole('group', { name: '종류' }).getByRole('button', { name: '식당 정보' }).click()
  await expect.poll(() => db.called('admin_feedback').at(-1)).toMatchObject({ p_store: 2, p_kind: 'report' })
})

const risks = () => {
  const day = (i) => new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10)
  return {
    days: [186, 147, 129, 102].map((mb, i) => ({ day: day(i), db: mb * 1048576, files: 203 * 1048576, chat: 5, chat_limit: 150 })).reverse(),
    tables: [{ name: 'restaurants', bytes: 80 * 1048576 }, { name: 'pipeline_candidates', bytes: 76 * 1048576 }, { name: 'spatial_ref_sys', bytes: 7 * 1048576 }],
    started_at: ago(5), connections: 12, max_connections: 60, visits: 0, visit_days: 0, day_visits: 0,
    slow: [{ name: 'restaurants', role: 'anon', calls: 109, usual_ms: 20, worst_ms: 1847 }, { name: 'local_list', role: 'anon', calls: 7, usual_ms: 135, worst_ms: 824 }],
  }
}

test('문제 예측에서 가까운 문제와 손님이 늘 때를 보고 공지 초안을 쓴다', async ({ page, db }) => {
  Object.assign(db.rpc, { admin_risks: risks, admin_local: () => ({ licensed: 1, as_of: ago(0), rows: [] }), admin_notices: () => ({ notices: [], switches: [] }) })
  await page.goto('/admin/todo')
  await page.getByRole('link', { name: /DB 저장 공간이 가득 차는 문제/ }).click()
  await expect(page.getByRole('heading', { name: '지금 준비할 문제가 1가지 있어요' })).toBeVisible()
  await expect(page.getByText(/약 11일 뒤에 가득 차요/)).toBeVisible()
  await page.getByRole('button', { name: '10,000회' }).click()
  await expect(page.getByRole('status').filter({ hasText: '하루 10,000회면' })).toContainText('모두 4가지')
  await page.getByText('방송이나 SNS로 손님이 갑자기 몰릴 때').click()
  await page.getByRole('link', { name: '손님에게 공지 쓰기' }).click()
  await expect(page.getByLabel('공지 내용')).toHaveValue(/화면이 조금 느릴 수 있어요/)
})

test('지금 숫자를 읽지 못해도 상황별 할 일은 볼 수 있다', async ({ page, db }) => {
  db.fail.add('admin_risks')
  await page.goto('/admin/risks')
  await expect(page.getByText('지금 숫자를 불러오지 못했어요')).toBeVisible({ timeout: 20_000 })
  await page.getByText('사이트가 아예 열리지 않을 때').click()
  await expect(page.getByRole('link', { name: 'Vercel 장애 안내' })).toBeVisible()
})

test('관리자는 이유를 적어야 신고된 글을 가리거나 지운다', async ({ page, db }) => {
  Object.assign(db.rpc, {
    admin_market: () => ({ open: false, posts: [{ id: 'p1', kind: 'sell', category: 'fire', title: '3구 업소용 화구', price: 120000, place: '서귀포시 중문동', state: '매일 닦아서 썼어요', faults: '없어요', electric: false, gas: 'LPG', mark: '23-1234', photos: [], status: 'open', at: ago(5), store: '바다식당', reason: null, hidden_until: null, ban: null }], reports: [{ id: 'r1', post: 'p1', title: '3구 업소용 화구', reason: 'banned', note: '각인이 없어요', at: ago(3) }] }),
    admin_act_market: () => null,
  })
  await page.goto('/admin/market')
  await expect(page.getByText('게시판이 닫혀 있어요')).toBeVisible()
  await expect(page.getByText('각인이 없어요')).toBeVisible()
  const hide = page.getByRole('button', { name: '30일 가리기' })
  await expect(hide).toBeDisabled()
  await page.getByRole('textbox', { name: /이유/ }).fill('각인을 확인해요')
  await hide.click()
  await expect.poll(() => db.called('admin_act_market')[0]).toEqual({ p_post: 'p1', p_action: 'hide', p_reason: '각인을 확인해요' })
})

test('친구 신고: 고른 메시지만 보고 이용을 제한한다', async ({ page, db }) => {
  const data = { open: true, chat: false, people: 12, pairs: 7, week: 3, bans: [], reports: [{ id: 'r1', name: '국수파', reason: 'money', note: '자꾸 돈을 달래요', messages: [{ text: '돈 좀 보내 줘', at: ago(3) }], at: ago(2), left: false, before: 1, ban: null }] }
  Object.assign(db.rpc, { admin_friends: () => data, admin_close_friend_report: () => { data.reports = []; return null }, admin_open_friends: (b) => { data.chat = b.p_chat; return null } })
  await page.goto('/admin/friends')
  await expect(page.getByText('돈 좀 보내 줘')).toBeVisible()
  await expect(page.getByRole('button', { name: '7일 제한' })).toBeDisabled()
  await page.getByRole('textbox', { name: /이유/ }).fill('돈을 요구함')
  await page.getByRole('button', { name: '7일 제한' }).click()
  await confirmBox(page).getByRole('button', { name: '7일 제한' }).click()
  await expect(page.getByText('처리할 신고가 없어요')).toBeVisible()
  expect(db.called('admin_close_friend_report')).toEqual([{ p_id: 'r1', p_ban: '7', p_reason: '돈을 요구함' }])
  await page.getByRole('button', { name: '채팅 열기' }).click()
  await confirmBox(page).getByRole('button', { name: '열기' }).click()
  await expect(page.getByText('친구와 채팅이 열려 있어요')).toBeVisible()
})

test('관리자는 확인할 글만 먼저 보고, 이유를 적어 처리한다', async ({ page, db }) => {
  const post = (id, more) => ({ id, topic: 'save', title: '육수값이 올랐어요', body: '다 같이 가격 올리면 어떨까요?', official: false, comment: false, status: 'open', hidden_until: null, reason: null, appeal: null, hold: null, at: ago(5), name: '밤골목 솥', store: '바다식당', ban: null, ...more })
  Object.assign(db.rpc, {
    admin_talk: () => ({ open: false, check_all: true, posts: [post('p1', { status: 'held', hold: 'price' }), post('p2', { title: '보통 글' }), post('p3', { status: 'held', title: null, comment: true, topic: null, body: '얕은 통에 나눠 담아요' })],
      reports: [{ id: 'r1', post: null, copy: '지운 글이에요', reason: 'privacy', note: null, at: ago(3), name: '돌담집', can_ban: true }] }),
    admin_act_talk: () => null, admin_check_talk: () => null, admin_save_talk: () => null, admin_ban_talk: () => null,
  })
  await page.goto('/admin/talk')
  await expect(page.getByText('게시판이 닫혀 있어요')).toBeVisible()
  await expect(page.getByText('보통 글')).toBeHidden()
  // 올리기 전 확인은 이유 없이도 보이게 할 수 있지만, 지우려면 이유가 있어야 한다
  const reply = page.locator('article', { hasText: '얕은 통에' })
  await expect(reply.getByRole('button', { name: '지우기' })).toBeDisabled()
  await reply.getByRole('button', { name: '보이기' }).click()
  await expect.poll(() => db.called('admin_act_talk')[0]).toEqual({ p_post: 'p3', p_action: 'show', p_reason: '운영자가 확인했어요.' })
  await page.getByRole('button', { name: '먼저 확인하기 끄기' }).click()
  await confirmBox(page).getByRole('button', { name: '끄기' }).click()
  await expect.poll(() => db.called('admin_check_talk')[0]).toEqual({ p_on: false })
  const item = page.locator('article', { hasText: '다 같이 가격' }).filter({ hasText: '올리기 전 확인' })
  const show = item.getByRole('button', { name: '보이기' })
  await item.getByRole('textbox', { name: /이유/ }).fill('경험을 묻는 글이에요')
  await show.click()
  await expect.poll(() => db.called('admin_act_talk')[1]).toEqual({ p_post: 'p1', p_action: 'show', p_reason: '경험을 묻는 글이에요' })
  const gone = page.locator('article', { hasText: '지운 글이에요' })
  await gone.getByRole('textbox', { name: /이유/ }).fill('직원 정보를 올렸어요')
  await gone.getByRole('button', { name: '사장님 7일 제한' }).click()
  await confirmBox(page).getByRole('button', { name: '멈추기' }).click()
  await expect.poll(() => db.called('admin_ban_talk')[0]).toEqual({ p_target: 'r1', p_days: 7, p_reason: '직원 정보를 올렸어요' })
  await page.getByRole('button', { name: '읽을거리 쓰기' }).click()
  await page.getByRole('textbox', { name: '제목' }).fill('재고 적는 법')
  await page.getByRole('textbox', { name: '내용' }).fill('하루 한 번 적어요')
  await page.getByRole('button', { name: '올리기', exact: true }).click()
  await expect.poll(() => db.called('admin_save_talk')[0]).toMatchObject({ p_topic: 'save', p_title: '재고 적는 법' })
})

for (const korean of [false, true]) test(`${korean ? '내국인' : '외국인'} 유입을 언어와 들어온 곳으로 나눠 본다`, async ({ page, db }) => {
  const period = (n) => ({ visitors: n, visits: n * 2, known_visits: n * 10, member_visits: 4, abroad: n, in_korea: n, avg_seconds: 95, detail_visits: n, login_visits: 3, action_visits: 5 })
  db.rpc.admin_visitors = ({ p_days }) => ({
    since: ago(500), now: period(40), prev: period(20),
    days: Array.from({ length: p_days }, (_, i) => ({ day: ago(24 * (p_days - 1 - i)).slice(0, 10), visits: 5 + (i * 7) % 12 })),
    langs: [{ key: 'en', count: 44, abroad: 30, avg_seconds: 100 }, { key: 'ja', count: 20, abroad: 8, avg_seconds: 90 }, { key: 'zh-TW', count: 16, abroad: 2, avg_seconds: 80 }],
    sources: [{ key: 'google.com', count: 50 }, { key: 'reddit.com', count: 30 }],
    devices: [{ key: 'mobile', count: 70 }, { key: 'desktop', count: 10 }],
    actions: [{ key: 'directions', count: 5 }],
  })
  await page.goto(korean ? '/admin/domestic' : '/admin/foreign')
  await expect(page.getByRole('heading', { name: korean ? '내국인 유입' : '외국인 유입' })).toBeVisible()
  await expect(page.getByText('해외 40회, 한국 40회')).toBeVisible()
  await expect(page.getByText('중국어 (번체)')).toHaveCount(korean ? 0 : 2)
  await expect(page.getByText('reddit.com')).toBeVisible()
  await page.getByRole('button', { name: '30일', exact: true }).click()
  await expect.poll(() => db.called('admin_visitors').at(-1)).toEqual({ p_days: 30, p_korean: korean })
})

test('외국인 방문이 없으면 숫자 대신 안내가 나온다', async ({ page, db }) => {
  const none = { visitors: 0, visits: 0, known_visits: 0, member_visits: 0, abroad: 0, in_korea: 0, avg_seconds: 0, detail_visits: 0, login_visits: 0, action_visits: 0 }
  db.rpc.admin_visitors = () => ({ since: null, now: none, prev: none, days: [], langs: [], sources: [], devices: [], actions: [] })
  await page.goto('/admin/foreign')
  await expect(page.getByText('아직 모인 기록이 없어요')).toBeVisible()
})
