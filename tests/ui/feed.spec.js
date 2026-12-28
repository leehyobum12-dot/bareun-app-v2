// 사장님 소식과 팔로우. 운영에서는 꺼 두었고 시험할 때만 켠다 (playwright.config.js의 VITE_OWNER_FEED)
import { ago, confirmBox, expect, ME, PNG, test } from './app.js'

const post = (id, more = {}) => ({ id, kind: 'menu', title: '오늘 옥돔이 들어왔어요', body: '아침에 받은 옥돔으로 구이 정식을 해요.', photos: [`${ME}/a.jpg`], at: ago(3), ...more })
const feed = (more = {}) => ({ owner: true, mine: false, following: false, posts: [post('n1'), post('n2', { title: null, kind: 'closed', photos: [] }), post('n3', { title: '셋째 소식', photos: [] })], ...more })
const event = { id: 'e1', kind: 'price', menu: '갈치조림', regular: 15000, price: 13000, extra: null, days: 'all', from: null, to: null, until: '2099-12-31', note: null }
const follows = () => ({
  fresh: 2,
  stores: [{ id: 2, name: '애월갈치', region: '제주시 애월읍', open: true, last: ago(3) }, { id: 9, name: '닫은식당', region: '제주시', open: false, last: null }],
  posts: [post('n1', { store: 2, name: '애월갈치', fresh: true }), { id: 'e1', at: ago(9), event, store: 2, name: '애월갈치', fresh: true }],
})

test('가게 상세에서 소식을 보고, 비회원은 로그인한 뒤에 팔로우한다', async ({ page, db }) => {
  db.rpc.store_feed = () => feed()
  await page.goto('/r/2')
  await expect(page.getByText('사장님이 함께하는 가게')).toBeVisible()
  await expect(page.getByRole('img', { name: '애월갈치 사장님이 올린 사진 1' })).toBeVisible()
  await expect(page.getByText('셋째 소식')).toBeHidden()
  await page.getByRole('button', { name: '소식 1개 더 보기' }).click()
  await expect(page.getByText('셋째 소식')).toBeVisible()
  await page.getByRole('button', { name: '애월갈치 사장님 팔로우' }).click()
  await expect(page.getByText('사장님 팔로우는')).toBeVisible()
  expect(db.called('follow_store')).toEqual([])
})

test('회원은 팔로우하고 끊고, 사람이 찍힌 사진을 신고하면 바로 가려진다', async ({ page, signIn, db }) => {
  await signIn()
  const data = feed()
  db.rpc.store_feed = () => data
  db.rpc.follow_store = ({ p_on }) => { data.following = p_on; return null }
  await page.goto('/r/2')
  const button = page.getByRole('button', { name: '애월갈치 사장님 팔로우' })
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  expect(db.called('follow_store')).toEqual([{ p_store: 2, p_on: true }, { p_store: 2, p_on: false }])

  db.rpc.report_store_news = () => { data.posts.shift(); return true }
  await page.getByRole('region', { name: '사장님 소식' }).getByRole('button', { name: '신고' }).first().click()
  const sheet = page.getByRole('dialog', { name: '소식에 어떤 문제가 있나요?' })
  await expect(sheet.getByRole('button', { name: '보내기' })).toBeDisabled()
  await sheet.getByRole('button', { name: '사람이 허락 없이 찍힌 사진이에요' }).click()
  await sheet.getByRole('button', { name: '보내기' }).click()
  await expect(page.getByText('소식을 먼저 가렸어요')).toBeVisible()
  await expect(page.getByText('오늘 옥돔이 들어왔어요')).toBeHidden()
  expect(db.called('report_store_news')).toEqual([{ p_id: 'n1', p_reason: 'photo', p_body: '' }])
})

test('마이페이지에서 새 소식을 보고, 사장님 목록에서 팔로우를 끊는다', async ({ page, signIn, db }) => {
  await signIn()
  const data = follows()
  db.rpc.my_follows = () => data
  db.rpc.see_follows = () => { data.fresh = 0; return null }
  db.rpc.follow_store = () => { data.stores.shift(); data.posts = []; return null }
  await page.goto('/mypage')
  const row = page.getByRole('button', { name: /팔로우한 사장님/ })
  await expect(row).toContainText('새 소식 2')
  await row.click()
  await expect(page.getByRole('heading', { name: '오늘 옥돔이 들어왔어요' })).toBeVisible()
  await expect(page.getByText('13,000원')).toBeVisible()
  await expect(page.getByText('새 소식', { exact: true })).toHaveCount(2)
  await expect.poll(() => db.called('see_follows').length).toBe(1)
  await page.getByRole('group', { name: '팔로우한 사장님' }).getByRole('button', { name: /사장님/ }).click()
  await expect(page.getByText('지금은 볼 수 없는 가게예요')).toBeVisible()
  await page.getByRole('button', { name: '애월갈치 사장님 팔로우' }).click()
  await confirmBox(page).getByRole('button', { name: '끊기' }).click()
  await expect(page.getByRole('link', { name: /애월갈치/ })).toBeHidden()
  expect(db.called('follow_store')).toEqual([{ p_store: 2, p_on: false }])
  await page.goBack()
  await expect(row).not.toContainText('새 소식')
})

test('관리자가 끄면 팔로우와 새 소식 화면이 사라지고 예전 소식만 보인다', async ({ page, signIn, db }) => {
  await signIn()
  db.rpc.app_state = () => ({ off: { feed: '' }, notices: [] })
  db.rpc.store_board = () => ({ today: null, news: [{ id: 'n1', body: '예전 모양 소식', at: ago(3) }] })
  await page.goto('/r/2')
  await expect(page.getByText('예전 모양 소식')).toBeVisible()
  await expect(page.getByRole('button', { name: /사장님 팔로우/ })).toHaveCount(0)
  await page.goto('/mypage')
  await expect(page.getByText('저장한 식당')).toBeVisible()
  await expect(page.getByRole('button', { name: /팔로우한 사장님/ })).toHaveCount(0)
  await page.goto('/following')
  await expect(page.getByText('지금은 볼 수 없어요')).toBeVisible()
  expect(db.called('my_follows')).toEqual([])
})

test('사장님은 사진을 확인해야 소식을 올리고, 팔로우한 손님은 수만 본다', async ({ page, signIn, db }) => {
  await signIn({ user_type: 'owner' })
  db.tables.restaurants[1].owner_id = ME
  db.tables.owner_verifications = [{ id: 'v1', restaurant_id: 2, owner_id: ME, status: 'approved', updated_at: ago(1) }]
  const mine = { followers: 12, month: 1, posts: [{ ...post('n1'), hidden: true, why: 'report' }] }
  db.rpc.my_store_news = () => mine
  db.rpc.add_store_post = ({ p_id, p_post }) => { mine.posts.unshift({ ...post(p_id), ...p_post, hidden: false, why: null }); return null }
  db.rpc.delete_store_news = ({ p_id }) => { mine.posts = mine.posts.filter((p) => p.id !== p_id); return null }
  await page.goto('/owner?view=tell')
  await expect(page.getByText('12명')).toBeVisible()
  await expect(page.getByText('확인하는 동안 가려 두었어요')).toBeVisible()
  await page.getByRole('group', { name: '소식 종류' }).getByRole('button', { name: '재료 이야기' }).click()
  await page.getByRole('textbox', { name: '제목 (선택)' }).fill('새벽 시장에 다녀왔어요')
  await page.getByRole('textbox', { name: '내용' }).fill('제철 무가 달아요.')
  const send = page.getByRole('button', { name: '소식 올리기' })
  await expect(send).toBeEnabled()
  await page.getByLabel('소식 사진').setInputFiles(PNG)
  await expect(page.getByRole('img', { name: '올린 사진 1' })).toBeVisible()
  await expect(send).toBeDisabled()
  await page.getByRole('checkbox', { name: /손님 얼굴이 없어요/ }).check()
  await send.click()
  await expect(page.getByText('새벽 시장에 다녀왔어요')).toBeVisible()
  expect(db.called('add_store_post')[0]).toMatchObject({ p_store: 2, p_post: { kind: 'food', title: '새벽 시장에 다녀왔어요', body: '제철 무가 달아요.', mine: true, photos: [expect.stringContaining(ME)] } })
  await page.getByRole('button', { name: /소식 지우기: 새벽/ }).click()
  await confirmBox(page).getByRole('button', { name: '지우기' }).click()
  await expect(page.getByText('새벽 시장에 다녀왔어요')).toBeHidden()
})
