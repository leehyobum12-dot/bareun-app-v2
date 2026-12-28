// 친구와 채팅. 운영에서는 꺼 두었고 시험할 때만 켠다 (playwright.config.js의 VITE_FRIENDS)
import { ago, confirmBox, expect, test } from './app.js'

const id = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const board = (more = {}) => ({ chat: true, name: '밥친구', ban: null, waiting: [], friends: [], blocks: [], reports: [], ...more })
const friend = (more = {}) => ({ id: id(1), name: '국수파', since: ago(500), ended: false, last: { text: '좋아', store: null, mine: false, at: ago(1) }, unread: 2, ...more })
const message = (n, more = {}) => ({ id: id(100 + n), mine: false, text: `메시지 ${n}`, store: null, name: null, liked: false, at: ago(100 - n / 100), ...more })
const room = (messages, more = {}) => ({ name: '국수파', ended: false, open: true, messages, ...more })
/** 창을 열거나 메시지를 보내면 서버의 자료가 바뀌는 것처럼 답한다 */
const answerChat = (db, data) => {
  db.rpc.friend_chat = () => data
  db.rpc.send_friend_message = (b) => { data.messages.push({ id: b.p_id, mine: true, text: b.p_text, store: b.p_store, name: b.p_store && '애월갈치', liked: false, at: new Date().toISOString() }); return null }
}

test('마이페이지에서 들어가 별명을 정하고 초대 링크를 복사한다', async ({ page, signIn, db, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await context.addInitScript(() => { navigator.share = undefined })
  await signIn()
  const data = board({ name: null })
  db.rpc.friend_board = () => data
  await page.goto('/mypage')
  await page.getByRole('button', { name: '친구', exact: true }).click()
  const start = page.getByRole('button', { name: '시작하기' })
  await page.getByRole('textbox', { name: '친구에게 보일 별명' }).fill('밥친구')
  await expect(start).toBeDisabled()
  await page.getByRole('button', { name: '이용 규칙 보기' }).click()
  await expect(page.getByText('욕설, 협박, 괴롭힘, 따돌림')).toBeVisible()
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await page.getByRole('checkbox', { name: /모으고 쓰는 데 동의/ }).check()
  db.rpc.save_friend_name = (b) => { data.name = b.p_name; return null }
  await start.click()
  await expect(page.getByText('아직 친구가 없어요')).toBeVisible()
  expect(db.called('save_friend_name')).toEqual([{ p_name: '밥친구', p_agree: true }])

  db.rpc.make_friend_invite = () => id(9)
  await page.getByRole('button', { name: '친구 초대하기' }).click()
  await expect(page.getByText('초대해도 포인트나 상품은 없어요')).toBeVisible()
  await page.getByRole('button', { name: '링크 복사' }).click()
  await expect(page.getByText('링크를 복사했어요')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(new RegExp(`밥친구 님이[^]*/friends/invite/${id(9)}$`))
  expect(db.called('make_friend_invite')).toHaveLength(1)
})

test('휴대폰의 보내기 창으로 카카오톡이나 다른 앱에 보낸다', async ({ page, signIn, db, context }) => {
  await context.addInitScript(() => { navigator.share = async (data) => { window.shared = data } })
  await signIn()
  db.rpc.friend_board = () => board()
  db.rpc.make_friend_invite = () => id(9)
  await page.goto('/friends')
  await page.getByRole('button', { name: '친구 초대하기' }).click()
  await page.getByRole('button', { name: '카카오톡이나 다른 앱으로 보내기' }).click()
  await expect.poll(() => page.evaluate(() => window.shared?.url)).toContain(`/friends/invite/${id(9)}`)
})

test('초대받은 사람은 로그인한 뒤에 보낸 사람을 보고, 별명을 정해 받아들인다', async ({ page, db }) => {
  await page.goto(`/friends/invite/${id(9)}`)
  await expect(page.getByText('누가 보냈는지는 로그인하면')).toBeVisible()
  expect(db.called('see_friend_invite')).toEqual([])
  await page.getByRole('button', { name: '로그인하고 초대 보기' }).click()
  await expect(page.getByText('카카오와 구글 어느 쪽이든 괜찮아요')).toBeVisible()
  await expect(page.getByRole('button', { name: /구글/ })).toBeVisible()
})

test('로그인하고 돌아오면 받은 초대로 이어진다', async ({ page, signIn, db, context }) => {
  await signIn()
  const letter = { state: 'open', name: '밥친구', me: null }
  db.rpc.see_friend_invite = () => letter
  db.rpc.save_friend_name = (b) => { letter.me = b.p_name; return null }
  db.rpc.join_friend_invite = () => { letter.state = 'sent'; return null }
  await context.addInitScript((invite) => {
    if (sessionStorage.once) return
    Object.assign(sessionStorage, { once: '1', 'after-login': 'invite', 'after-login-store': invite })
  }, id(9))
  await page.goto('/')
  await expect(page).toHaveURL(new RegExp(`/friends/invite/${id(9)}$`))
  await expect(page.getByRole('heading', { name: '밥친구 님의 친구가 되시겠어요?' })).toBeVisible()
  await page.getByRole('textbox', { name: '친구에게 보일 별명' }).fill('국수파')
  await page.getByRole('checkbox', { name: /모으고 쓰는 데 동의/ }).check()
  await page.getByRole('button', { name: '다음' }).click()
  await expect(page.getByText('내 별명 (국수파)')).toBeVisible()
  await page.getByRole('button', { name: '친구 하기' }).click()
  await expect(page.getByText('밥친구 님의 확인을 기다려요')).toBeVisible()
})

test('초대받은 사람을 확인하고, 목록에서 대화로 들어간다', async ({ page, signIn, db }) => {
  await signIn()
  const data = board({ waiting: [{ id: id(9), name: '귤밭산책', at: ago(1) }], friends: [friend(), friend({ id: id(2), name: '돌담', last: { text: null, store: '애월갈치', mine: true, at: ago(30) }, unread: 0 })] })
  db.rpc.friend_board = () => data
  db.rpc.answer_friend_invite = () => { data.waiting = []; return id(3) }
  await page.goto('/friends')
  await expect(page.getByText('애월갈치 식당을 보냈어요')).toBeVisible()
  await page.getByRole('button', { name: '맞아요' }).click()
  await expect(page.getByText('귤밭산책 님과 친구가 되었어요.')).toBeVisible()
  expect(db.called('answer_friend_invite')).toEqual([{ p_id: id(9), p_accept: true }])
  answerChat(db, room([message(1)]))
  await page.getByRole('link', { name: /국수파/ }).click()
  await expect(page.getByText('메시지 1')).toBeVisible()
})

test('글과 식당을 보내고, 실패하면 같은 번호로 다시 보낸다', async ({ page, signIn, db }) => {
  await signIn()
  db.rpc.my_stamps = () => ({ today: '2026-12-28', keeper: false, saved: [{ ...db.tables.restaurants[1], shown: true, kind: 'wish' }], places: [], recent: [], together: [] })
  const data = room([message(1), message(2, { text: null, store: 1, name: '바른국밥' })])
  answerChat(db, data)
  db.rpc.like_friend_store = (b) => { data.messages.find((m) => m.id === b.p_id).liked = b.p_on; return null }
  await page.goto(`/friends/${id(1)}`)
  const like = page.getByRole('button', { name: '여기 좋아요' })
  await like.click()
  await expect(like).toHaveAttribute('aria-pressed', 'true')
  expect(db.called('like_friend_store')).toEqual([{ p_id: id(102), p_on: true }])

  const write = page.getByRole('textbox', { name: '메시지 쓰기' })
  db.fail.add('send_friend_message')
  await write.fill('토요일 점심 어때?')
  await page.getByRole('button', { name: '보내기', exact: true }).click()
  await expect(write).toHaveValue('')
  await expect(page.getByRole('alert')).toBeVisible()
  db.fail.clear()
  await page.getByRole('button', { name: '다시 보내기' }).click()
  await expect(page.getByRole('alert')).toBeHidden()
  await expect(page.getByText('토요일 점심 어때?')).toHaveCount(1)
  const sent = db.called('send_friend_message')
  expect(sent).toHaveLength(2)
  expect(sent[1]).toEqual({ ...sent[0], p_text: '토요일 점심 어때?', p_store: null })

  await page.getByRole('button', { name: '식당 보내기' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /애월갈치/ }).click()
  await expect(page.locator('.fr-msg.mine .fr-store')).toContainText('애월갈치')
  expect(db.called('send_friend_message').at(-1)).toMatchObject({ p_text: null, p_store: 2 })
})

test('지난 메시지를 더 보아도 읽던 자리가 그대로다', async ({ page, signIn, db }) => {
  await signIn()
  const all = Array.from({ length: 130 }, (_, i) => message(i + 1))
  db.rpc.friend_chat = (b) => room(b.p_before ? all.slice(0, 30) : all.slice(30))
  await page.goto(`/friends/${id(1)}`)
  await expect(page.getByText('메시지 130', { exact: true })).toBeInViewport()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByRole('button', { name: '이전 메시지 보기' }).click()
  await expect(page.getByText('메시지 1', { exact: true })).toBeAttached()
  await expect(page.getByText('메시지 31', { exact: true })).toBeInViewport()
  await expect(page.locator('.fr-bubble')).toHaveCount(130)
})

test('고른 메시지로 신고하고 차단한다', async ({ page, signIn, db }) => {
  await signIn()
  db.rpc.friend_board = () => board()
  answerChat(db, room([message(1, { text: '돈 좀 보내 줘' }), message(2, { mine: true, text: '왜?' })]))
  db.rpc.report_friend = () => null
  db.rpc.block_friend = () => null
  await page.goto(`/friends/${id(1)}`)
  await page.getByRole('button', { name: '신고 · 차단' }).click()
  await page.getByRole('button', { name: '신고하기' }).click()
  const send = page.getByRole('button', { name: '신고 보내기' })
  await page.getByRole('radio', { name: '돈이나 인증 번호를 달라고 함' }).check()
  await expect(send).toBeDisabled()
  await expect(page.getByRole('checkbox', { name: /왜\?/ })).toHaveCount(0)
  await page.getByRole('checkbox', { name: /돈 좀 보내 줘/ }).check()
  await send.click()
  await expect(page).toHaveURL(/\/friends$/)
  expect(db.called('report_friend')[0]).toMatchObject({ p_friend: id(1), p_reason: 'money', p_messages: [id(101)] })
  expect(db.called('block_friend')).toEqual([{ p_id: id(1) }])
})

test('채팅을 닫으면 식당만 보내고, 친구는 물어본 뒤 끊는다', async ({ page, signIn, db }) => {
  await signIn()
  db.rpc.friend_board = () => board({ chat: false })
  db.rpc.end_friend = () => null
  answerChat(db, room([], { open: false }))
  await page.goto(`/friends/${id(1)}`)
  await expect(page.getByRole('button', { name: '식당 보내기' })).toBeVisible()
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await page.getByRole('button', { name: '신고 · 차단' }).click()
  await page.getByRole('button', { name: '친구 끊기' }).click()
  await confirmBox(page).getByRole('button', { name: '친구 끊기' }).click()
  await expect(page).toHaveURL(/\/friends$/)
  expect(db.called('end_friend')).toEqual([{ p_id: id(1) }])
})

test('관리자가 닫아 두면 마이페이지에 보이지 않는다', async ({ page, signIn, db }) => {
  await signIn()
  db.fail.add('friend_board')
  await page.goto('/mypage')
  await expect(page.getByRole('button', { name: '저장한 식당' })).toBeVisible()
  await expect(page.getByRole('button', { name: '친구', exact: true })).toHaveCount(0)
})
