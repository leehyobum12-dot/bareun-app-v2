// 가게 물건 거래. 운영에서는 꺼 두었고 시험할 때만 켠다 (playwright.config.js의 VITE_OWNER_MARKET)
import { ago, confirmBox, expect, ME, PNG, test } from './app.js'

const post = (id, more = {}) => ({ id, kind: 'sell', category: 'fire', title: '3구 업소용 화구', price: 120000, place: '서귀포시 중문동', bought: '2023년', state: '매일 닦아서 썼어요', faults: '왼쪽 점화가 가끔 안 돼요',
  electric: false, gas: 'LPG', mark: '23-1234', pickup: '직접, 평일 오후', photos: [], status: 'open', at: ago(5), ...more })
const board = (more = {}) => ({ me: null, ban: null, posts: [post('p1')], gone: [{ id: 'g1', removed: false, at: ago(30) }], mine: [], asks: [], blocks: [], reports: [], ...more })
const ME_INFO = { phone: '010-1234-5678', name: '홍길동', email: 'me@example.test', mail_no: null }

async function openMarket({ page, signIn, db }, data, view = '가게 물건 거래') {
  await signIn({ user_type: 'owner' })
  db.tables.restaurants[1].owner_id = ME
  db.tables.owner_verifications = [{ id: 'v1', restaurant_id: 2, owner_id: ME, status: 'approved', updated_at: ago(1) }]
  db.rpc.market_board = () => data
  await page.goto('/owner')
  const link = page.locator('.admin-menu a', { hasText: view })
  await expect(link).toBeAttached()
  if (!(await link.isVisible())) await page.locator('.admin-groups a', { hasText: '거래' }).click()
  await link.click()
}

test('규칙과 정보에 따로 동의해야 연락할 수 있고, 연락 전에는 판매자 정보가 없다', async ({ page, signIn, db }) => {
  const data = board()
  await openMarket({ page, signIn, db }, data)
  await expect(page.getByText('바른인증식당은 거래 당사자가 아니고')).toBeVisible()
  await expect(page.getByText('확인하는 동안 가렸어요')).toBeVisible()
  await page.getByRole('button', { name: /3구 업소용 화구/ }).click()
  await expect(page.getByText('23-1234 (판매자가 적은 번호)')).toBeVisible()
  await page.getByRole('button', { name: '규칙 보고 정보 적기' }).click()
  db.rpc.save_market_person = () => { data.me = { ...ME_INFO, name: null, email: null }; return null }
  await page.getByRole('textbox', { name: '전화번호' }).fill('010-1234-5678')
  const save = page.getByRole('button', { name: '저장하기' })
  await page.getByRole('checkbox', { name: /이용 규칙을 읽었고/ }).check()
  await expect(save).toBeDisabled()
  await page.getByRole('checkbox', { name: /모으고 쓰는 데 동의/ }).check()
  await save.click()
  await expect.poll(() => db.called('save_market_person')[0]?.p_data).toMatchObject({ phone: '010-1234-5678', rules: true, info: true })

  db.rpc.ask_market = () => { data.asks = [{ id: 'a1', post: 'p1', title: '3구 업소용 화구', status: 'waiting', sent: true, offer: null, open: true, info: null, note: null, at: ago(0) }]; return null }
  const ask = page.getByRole('button', { name: '연락 요청하기' })
  await expect(ask).toBeDisabled()
  await page.getByRole('checkbox', { name: '가게에서 쓰려고 사요' }).check()
  await page.getByRole('checkbox', { name: /내 정보를 보여 주는 데 동의/ }).check()
  await ask.click()
  await expect.poll(() => db.called('ask_market')[0]).toMatchObject({ p_post: 'p1', p_offer: null, p_agree: true })
  await expect(page.getByText('내가 보낸 요청 · 답을 기다려요')).toBeVisible()
})

test('가스 기구는 표시 번호와 사진이 있어야 올린다', async ({ page, signIn, db }) => {
  await openMarket({ page, signIn, db }, board({ me: ME_INFO }))
  await page.getByRole('button', { name: '글 올리기' }).click()
  await page.getByRole('group', { name: '물건 종류' }).getByRole('button', { name: '화구' }).click()
  await page.getByRole('textbox', { name: '물건 이름' }).fill('가스 화구')
  await page.getByRole('spinbutton', { name: '가격 (원)' }).fill('50000')
  await page.getByRole('textbox', { name: '지금 상태' }).fill('깨끗해요')
  await page.getByRole('textbox', { name: /고장 난 곳/ }).fill('없어요')
  await page.getByRole('button', { name: 'LPG' }).click()
  await expect(page.getByRole('status').filter({ hasText: '표시의 번호' })).toBeVisible()
  await page.getByRole('textbox', { name: /표시 번호/ }).fill('23-1234')
  await expect(page.getByRole('status').filter({ hasText: '사진을 올려' })).toBeVisible()
  await page.getByLabel('물건 사진').setInputFiles(PNG)
  await expect(page.getByAltText('올린 사진 1')).toBeAttached()
  const checks = page.locator('.ow-consent-check input')
  for (let i = 0; i < await checks.count(); i++) await checks.nth(i).check()
  db.rpc.save_market_post = () => null
  await page.locator('form').getByRole('button', { name: '글 올리기' }).click()
  await expect.poll(() => db.called('save_market_post')[0]?.p_post).toMatchObject({ kind: 'sell', gas: 'LPG', mark: '23-1234', price: 50000, checked: true })
  expect(db.called('save_market_post')[0].p_post.photos).toHaveLength(1)
})

test('받은 요청에 동의하고 받아들이며, 이어진 상대의 정보를 본다', async ({ page, signIn, db }) => {
  const item = { post: 'm1', note: null, offer: null, open: true, info: null, at: ago(2) }
  await openMarket({ page, signIn, db }, board({ me: ME_INFO, mine: [post('m1', { hidden_until: null, reason: null })], asks: [
    { ...item, id: 'a1', title: '받은 것', status: 'waiting', sent: false },
    { ...item, id: 'a2', title: '산 것', status: 'accepted', sent: true, info: { store: '바다식당', name: '김하나', address: '제주시 1', phone: '010-2222-3333', email: 'b@example.test', biz_no: '1234567890', mail_no: null } },
  ] }), '내 글과 연락')
  await expect(page.getByText('123-45-67890')).toBeVisible()
  db.rpc.answer_market_ask = () => null
  const accept = page.getByRole('button', { name: '받아들이기' })
  await expect(accept).toBeDisabled()
  await page.getByRole('checkbox', { name: /내 정보를 보여 주는 데 동의/ }).check()
  await accept.click()
  await expect.poll(() => db.called('answer_market_ask')[0]).toMatchObject({ p_id: 'a1', p_accept: true, p_agree: true })
  db.rpc.end_market_post = () => null
  await page.getByRole('button', { name: '거래 완료', exact: true }).click()
  await confirmBox(page).getByRole('button', { name: '거래 완료' }).click()
  await expect.poll(() => db.called('end_market_post')[0]).toEqual({ p_id: 'm1', p_done: true })
})
