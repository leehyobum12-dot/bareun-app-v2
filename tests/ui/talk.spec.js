// 사장님 이야기. 운영에서는 꺼 두었고 시험할 때만 켠다 (playwright.config.js의 VITE_OWNER_TALK)
import { ago, confirmBox, expect, ME, test } from './app.js'

const WHO = { name: '돌담집', food: '국밥·탕·면', staff: 'small' }
const post = (id, more = {}) => ({ id, topic: 'save', title: '남은 육수는 어떻게 보관하세요?', body: '점심에 남으면 저녁까지 쓰는데, 식히는 방법이 궁금해요.', official: false, at: ago(5), who: WHO, mine: false, alike: true, same_food: true, near: true, likes: 9, comments: 2, ...more })
const board = (more = {}) => ({ me: null, ban: null, posts: [
  post('p0', { title: '버리는 재료를 줄이는 재고 적는 법', body: '하루 한 번, 버린 것만 적어도 발주량이 보여요.', official: true, who: null, alike: false, same_food: false, near: false, likes: 0, comments: 0 }),
  post('p1'),
  post('p2', { topic: 'staff', title: '주말만 일하는 분 근무표, 어떻게 짜세요?', who: { name: '오름길', food: '카페·빵', staff: 'solo' }, alike: false, same_food: false, near: false }),
], gone: [{ id: 'g1', removed: false, at: ago(30) }], mine: [], blocks: [], reports: [], ...more })
const MY = { name: '밤골목 솥', food: '국밥·탕·면', staff: 'small', price: 'value', menu: 'few', serve: 'hall', booking: null, shape: null }
const detail = (more = {}) => ({ ...post('p1'), edited: false, live: true, liked: false, comments: [
  { id: 'c1', body: '얕은 통에 나눠 담아 얼음물에 식혀요.', at: ago(4), who: { name: '아침반찬', food: '밥·백반', staff: 'solo' }, mine: false, held: false, likes: 2, liked: false },
  { id: 'c2', gone: 'hidden' },
], ...more })

async function openTalk({ page, signIn, db }, data, view = '사장님 이야기') {
  await signIn({ user_type: 'owner' })
  db.tables.restaurants[1].owner_id = ME
  db.tables.owner_verifications = [{ id: 'v1', restaurant_id: 2, owner_id: ME, status: 'approved', updated_at: ago(1) }]
  db.rpc.talk_board = () => data
  db.rpc.talk_post = () => detail()
  await page.goto('/owner')
  const link = page.locator('.admin-menu a', { hasText: view })
  await expect(link).toBeAttached()
  if (!(await link.isVisible())) await page.locator('.admin-groups a', { hasText: '이웃' }).click()
  await link.click()
}

test('소개를 적을 때 규칙, 정보, 운영 방식에 따로 동의한다', async ({ page, signIn, db }) => {
  const data = board()
  await openTalk({ page, signIn, db }, data)
  await expect(page.getByText('확인하는 동안 가렸어요')).toBeVisible()
  await page.getByRole('button', { name: '소개 적고 시작하기' }).click()
  await page.getByRole('textbox', { name: '별명' }).fill('밤골목 솥')
  await page.getByRole('button', { name: '국밥·탕·면' }).click()
  await page.getByRole('button', { name: '직원 1~4명' }).click()
  await page.getByRole('button', { name: '부담 없는 값에 많이' }).click()
  const start = page.getByRole('button', { name: '시작하기' })
  await page.getByRole('checkbox', { name: /이용 규칙을 읽었고/ }).check()
  await expect(start).toBeDisabled()
  await page.getByRole('checkbox', { name: /게시판에 쓰는 정보/ }).check()
  await expect(page.getByRole('status').filter({ hasText: '운영 방식을 쓰는 데 동의하거나' })).toBeVisible()
  await page.getByRole('checkbox', { name: /고른 운영 방식/ }).check()
  db.rpc.save_talk_person = () => { data.me = MY; return null }
  await start.click()
  await expect.poll(() => db.called('save_talk_person')[0]?.p_data).toMatchObject({ name: '밤골목 솥', food: '국밥·탕·면', staff: 'small', price: 'value', menu: null, rules: true, info: true, style: true })
  await page.getByRole('button', { name: '나와 비슷한 가게', exact: true }).click()
  await expect(page.getByText('남은 육수는')).toBeVisible()
  await expect(page.getByText('운영자 읽을거리')).toBeVisible()
  await expect(page.getByText('주말만 일하는 분')).toBeHidden()
})

test('전화번호는 막고, 가격을 맞추자는 글은 확인을 요청한다', async ({ page, signIn, db }) => {
  await openTalk({ page, signIn, db }, board({ me: MY }))
  await page.getByRole('button', { name: '글쓰기' }).click()
  await page.getByRole('group', { name: '이야깃거리' }).getByRole('button', { name: '재료 아끼기' }).click()
  await page.getByRole('textbox', { name: '제목' }).fill('육수값이 너무 올랐어요')
  const body = page.getByRole('textbox', { name: '내용' })
  await body.fill('이 동네 국밥집은 다 같이 가격 올리면 어떨까요? 010-0000-0000')
  await expect(page.getByText('이대로는 올릴 수 없어요')).toBeVisible()
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  await expect(page.getByRole('button', { name: '운영자 확인 요청하기' })).toBeDisabled()
  await body.fill('이 동네 국밥집은 다 같이 가격 올리면 어떨까요?')
  await expect(page.getByText('담합이 될 수 있어요')).toBeVisible()
  db.rpc.save_talk_post = () => 'held'
  await page.getByRole('button', { name: '운영자 확인 요청하기' }).click()
  await expect(page.getByText('운영자가 확인한 뒤에 보여요.', { exact: true })).toBeVisible()
  expect(db.called('save_talk_post')[0].p_post).toMatchObject({ topic: 'save', checked: true })
})

test('글에 댓글을 쓰고, 댓글을 신고하고, 글쓴이를 차단한다', async ({ page, signIn, db }) => {
  await openTalk({ page, signIn, db }, board({ me: MY }))
  await page.getByRole('button', { name: /남은 육수는/ }).click()
  await expect(page.getByText('가린 댓글이에요')).toBeVisible()
  await expect(page.getByText('공식 안내를 꼭 확인')).toBeVisible()
  db.rpc.save_talk_comment = () => 'open'
  await page.getByRole('textbox', { name: '댓글 쓰기' }).fill('저도 궁금해요')
  await page.getByRole('button', { name: '댓글 올리기' }).click()
  await expect.poll(() => db.called('save_talk_comment')[0]).toMatchObject({ p_post: 'p1', p_body: '저도 궁금해요' })
  db.rpc.report_talk = () => null
  await page.locator('.tk-comment').first().getByRole('button', { name: '신고' }).click()
  await page.getByRole('radio', { name: '손님이나 직원의 정보가 보여요' }).check()
  await page.getByRole('button', { name: '신고 보내기' }).click()
  await expect.poll(() => db.called('report_talk')[0]).toMatchObject({ p_post: 'c1', p_reason: 'privacy' })
  db.rpc.block_talk = () => null
  await page.getByRole('button', { name: '차단' }).first().click()
  await confirmBox(page).getByRole('button', { name: '차단하기' }).click()
  await expect.poll(() => db.called('block_talk')[0]).toMatchObject({ p_post: 'p1' })
  await expect(page.getByRole('heading', { name: '사장님 이야기' })).toBeVisible()
})

test('가려진 글의 이유를 보고 의견을 내고, 그만둘 수 있다', async ({ page, signIn, db }) => {
  await openTalk({ page, signIn, db }, board({ me: MY, mine: [{ id: 'm1', post: 'm1', topic: 'save', title: '육수 이야기', body: '내용', status: 'open', hidden_until: ago(-700), reason: '손님 정보가 보인다는 신고가 있어요', appeal: null, can_appeal: true, at: ago(9) }] }), '내 글과 소개')
  await expect(page.getByText('손님 정보가 보인다는 신고가 있어요')).toBeVisible()
  db.rpc.appeal_talk = () => null
  await page.getByRole('button', { name: '의견 내기' }).click()
  await page.getByRole('textbox', { name: '의견' }).fill('손님 이야기가 없어요')
  await page.getByRole('button', { name: '의견 보내기' }).click()
  await expect.poll(() => db.called('appeal_talk')[0]).toEqual({ p_id: 'm1', p_text: '손님 이야기가 없어요' })
  db.rpc.leave_talk = () => null
  await page.getByRole('button', { name: '사장님 이야기 그만두기' }).click()
  await confirmBox(page).getByRole('button', { name: '그만두기' }).click()
  await expect.poll(() => db.called('leave_talk').length).toBe(1)
})

test('메뉴 묶음이 모두 보여도 좁은 휴대폰에서 화면이 옆으로 밀리지 않는다', async ({ page, signIn, db }) => {
  await openTalk({ page, signIn, db }, board({ me: MY }))
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 640 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width)
  }
})

test('모든 글을 먼저 확인하는 동안에는 글을 쓰기 전에 알려 준다', async ({ page, signIn, db }) => {
  await openTalk({ page, signIn, db }, board({ me: MY, check_all: true }))
  await page.getByRole('button', { name: '글쓰기' }).click()
  await expect(page.getByText('지금은 운영자가 모든 글과 댓글을 확인한 뒤에 보여요.')).toBeVisible()
  await expect(page.getByRole('button', { name: '운영자 확인 요청하기' })).toBeVisible()
  await page.getByRole('textbox', { name: '내용' }).fill('다 같이 가격을 올리면 어떨까요')
  await expect(page.getByText('이대로는 보이지 않을 수 있어요.')).toBeVisible()
})
