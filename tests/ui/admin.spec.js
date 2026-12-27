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
  await page.getByRole('button', { name: '승인하기' }).click()
  await confirmBox(page).getByRole('button').last().click()
  await expect(page.getByText('승인 처리되었습니다').first()).toBeVisible()
  expect(db.called('approve_restaurant')[0]).toMatchObject({ p_verification_id: 'v1' })
})
