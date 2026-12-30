// 로그인한 회원과 사장님
import { ago, confirmBox, expect, ME, PNG, test } from './app.js'

test('가입할 때 약관에 동의해야 넘어간다', async ({ page, signIn, db }) => {
  await signIn({ onboarding_completed: false, terms_agreed: false })
  await page.goto('/')
  await expect(page).toHaveURL(/\/onboarding\/terms$/)
  const next = page.getByRole('button', { name: '동의하고 계속하기' })
  await expect(next).toBeDisabled()
  await page.locator('.consent-all').click()
  await next.click()
  await expect(page.locator('.home')).toBeVisible()
  expect(db.tables.profiles[0].terms_agreed).toBe(true)
})

test('상세에서 오늘 소식과 내 방문 기록을 본다', async ({ page, signIn, db }) => {
  await signIn()
  const [store] = db.tables.restaurants
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
  const place = { ...store, visits: 2 }
  db.rpc.store_board = () => ({ today: { day: today, status: 'sold_out', note: '내일 다시 열어요' }, news: [] })
  db.rpc.my_stamps = () => ({ today, keeper: false, saved: [{ ...store, kind: 'wish' }], places: [place], recent: [{ id: 1, on: today, store }], together: [] })
  await page.goto('/r/1')
  await expect(page.getByText('오늘 준비한 재료가 떨어졌어요')).toBeVisible()
  await expect(page.getByRole('button', { name: '관심' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '오늘 다녀옴' })).toBeDisabled()
  await expect(page.getByText('2번 다녀왔어요')).toBeVisible()
})

test('휴대폰은 다녀오면 방금 찍은 도장을 크게 보여 준다', async ({ page, signIn, db }, { project }) => {
  test.skip(project.name === 'PC', 'PC는 도장 그림을 띄우지 않는다')
  await signIn()
  const store = { ...db.tables.restaurants[1], shown: true }
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
  let visits = 2
  db.rpc.my_stamps = () => ({ today, keeper: false, saved: [], places: [{ ...store, visits, first: '2026-01-02', last: today }], recent: visits > 2 ? [{ id: 9, on: today, store }] : [], together: [] })
  db.rpc.add_visit = () => { visits = 3; return null }
  await page.goto('/r/2')
  await expect(page.locator('.st-board .seal.on')).toHaveCount(2)
  await page.getByRole('button', { name: '다녀왔어요' }).click()
  const sheet = page.getByRole('dialog', { name: '밥은 어땠어요?' })
  await expect(sheet.locator('.seal-press')).toBeVisible()
  await expect(sheet).toContainText('단골 도장을 찍었어요!')
  await sheet.getByRole('button', { name: '나중에' }).click()
  await expect(page.locator('.seal-head')).toContainText('단골 도장을 받았어요')
  await page.goto('/stamps')
  await expect(page.locator('.seal-grid li.on')).toHaveCount(2)
})

test('마이페이지에서 로그아웃한다', async ({ page, signIn }) => {
  await signIn()
  await page.goto('/mypage')
  await expect(page.getByText('홍길동').first()).toBeVisible()
  await page.getByText('로그아웃', { exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
})

test('회원은 관리자 화면에 들어가지 못한다', async ({ page, signIn, db }) => {
  await signIn()
  await page.goto('/admin/security')
  await expect(page).toHaveURL(/\/$/)
  expect(db.calls.filter((c) => c.name.startsWith('admin_'))).toEqual([])
})

test('사장님이 가게를 찾아 서류를 낸다', async ({ page, signIn, db }) => {
  await signIn()
  await page.goto('/owner')
  const search = page.getByRole('combobox', { name: '가게 이름이나 주소' })
  await search.fill('애월갈치')
  await search.press('Enter')
  await page.locator(':is(.dfind-list, .mfind-list) button').first().click()
  await page.getByRole('button', { name: '우리 가게가 맞아요' }).click()
  await page.locator('input[name=biz_reg_number]').pressSequentially('1234567890')
  await expect(page.locator('input[name=biz_reg_number]')).toHaveValue('123-45-67890')
  await page.getByRole('textbox', { name: /대표자 이름/ }).fill('홍길동')
  await page.getByLabel(/개업일/).fill('2020-01-02')
  await page.locator('input[type=file]').first().setInputFiles(PNG)
  for (const box of await page.locator('.ow-consent input').all()) await box.check()

  db.rpc.claim_restaurant = ({ p_restaurant_id }) => { db.tables.restaurants.find((s) => s.id === p_restaurant_id).owner_id = ME }
  db.rpc.submit_owner_review = ({ p_restaurant_id }) => {
    db.tables.owner_verifications = [{ id: 'v1', restaurant_id: p_restaurant_id, owner_id: ME, status: 'pending', updated_at: ago(0) }]
  }
  const send = page.getByRole('button', { name: '서류 제출하기' })
  await send.click()
  await expect(page.getByText(/없는 번호예요/)).toBeVisible() // 숫자의 짝이 맞지 않으면 보내지 않는다
  expect(db.called('claim_restaurant')).toEqual([])
  await page.locator('input[name=biz_reg_number]').fill('123-45-67891')
  await send.click()
  await expect(page.getByText('서류 심사 대기 중입니다')).toBeVisible()
  expect(db.called('submit_owner_review')[0]).toMatchObject({ p_restaurant_id: 2, p_biz_reg_number: '123-45-67891', p_owner_name: '홍길동', p_opened_on: '2020-01-02' })
})

test('사장님이 메뉴를 고친다', async ({ page, signIn, db }) => {
  await signIn({ user_type: 'owner' })
  db.tables.restaurants[1].owner_id = ME
  await page.goto('/owner')
  const menu = page.getByText('메뉴·영양소 관리')
  await expect(menu).toBeAttached()
  if (!(await menu.isVisible())) await page.getByRole('link', { name: '메뉴', exact: true }).click() // 휴대폰은 묶음을 먼저 고른다
  await menu.click()
  await page.locator('input[name=est_sodium_mg]').fill('700')
  await page.getByRole('button', { name: '메뉴 정보 저장하기' }).click()
  await expect(page.getByText('반영되었습니다').first()).toBeVisible()
  expect(db.tables.restaurants[1].est_sodium_mg).toBe(700)
})

test('손님이 메뉴와 가격을 알려 준다', async ({ page, signIn, db }) => {
  await signIn()
  db.tables.restaurants[0].main_menu = null
  const facts = { tips: null, my_tips: null }
  db.rpc.store_board = () => ({ today: null, news: [], facts })
  db.rpc.tell_menu = ({ p_tips }) => { facts.my_tips = p_tips; facts.tips = p_tips.map((tip) => ({ ...tip, people: 1 })) }
  await page.goto('/r/1')
  await page.getByRole('button', { name: /이 식당의 메뉴를 아시나요/ }).click()
  await page.getByRole('textbox', { name: '메뉴 이름' }).first().fill('소머리국밥')
  await page.getByRole('textbox', { name: '소머리국밥 가격' }).fill('11000')
  await page.getByRole('button', { name: '알려 주기', exact: true }).click()
  await expect(page.locator('.rd-menu')).toContainText('11,000원확인 전')
  expect(db.called('tell_menu')).toEqual([{ p_store: 1, p_tips: [{ name: '소머리국밥', price: 11000 }] }])
})

test('손님이 영업시간과 쉬는 날을 눌러서 알려 준다', async ({ page, signIn, db }) => {
  await signIn()
  const facts = { hour_tips: {}, hour_oks: {}, my_hours: null }
  db.rpc.store_board = () => ({ today: null, news: [], facts })
  db.rpc.tell_hours = ({ p_hours, p_closed }) => {
    facts.hour_tips = { hours: { value: p_hours, people: 1 }, closed: { value: p_closed, people: 1 } }
    facts.my_hours = { hours: p_hours, closed: p_closed }
  }
  await page.goto('/r/1')
  await page.getByRole('button', { name: /영업시간을 알려 주세요/ }).click()
  const sheet = page.getByRole('dialog', { name: /몇 시|쉬는 날/ })
  await sheet.getByRole('button', { name: '11:00' }).click()
  await sheet.getByRole('button', { name: '21:00' }).click()
  await sheet.getByRole('button', { name: '월요일' }).click()
  await sheet.getByRole('button', { name: '알려 주기' }).click()
  await expect(page.getByText('매주 월요일')).toBeVisible()
  expect(db.called('tell_hours')).toEqual([{ p_store: 1, p_hours: '11:00~21:00', p_closed: '1' }])
})

test('저장한 식당과 상세에 행사가 보인다', async ({ page, signIn, db }) => {
  await signIn()
  const [store] = db.tables.restaurants
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
  const event = { id: 'e1', kind: 'price', menu: '갈치조림', regular: 15000, price: 13000, extra: null, days: 'weekday', from: '13:30', to: '15:00', until: '2027-01-10', note: '포장은 빼요' }
  db.rpc.stores_with_events = () => ({ [store.id]: event })
  db.rpc.store_events_now = () => [event]
  db.rpc.my_stamps = () => ({ today, keeper: false, saved: [{ ...store, kind: 'regular', shown: true }], places: [], recent: [], together: [] })
  await page.goto('/saved')
  await expect(page.getByText('갈치조림 13,000원 · 평일 13:30~15:00 · 1월 10일까지')).toBeVisible()
  await page.getByRole('button', { name: new RegExp(store.store_name) }).first().click()
  await expect(page.getByText('사장님이 알린 행사')).toBeVisible()
  await expect(page.getByText('평소 15,000원')).toBeVisible()
})

test('사장님이 재고를 세고 직원을 더하고 매출을 적는다', async ({ page, signIn, db }) => {
  await signIn({ user_type: 'owner' })
  db.tables.restaurants[1].owner_id = ME
  db.tables.owner_verifications = [{ id: 'v1', restaurant_id: 2, owner_id: ME, status: 'approved', updated_at: ago(1) }]
  db.rpc.save_owner_stock = () => null
  db.rpc.save_owner_staff = () => null
  db.rpc.save_owner_entry = () => null
  db.rpc.save_owner_event = () => null
  db.rpc.save_owner_mark = () => null
  const open = async (group, name) => {
    const link = page.locator('.admin-menu a', { hasText: name })
    await expect(link).toBeAttached()
    if (!(await link.isVisible())) await page.locator('.admin-groups a', { hasText: group }).click() // 휴대폰은 묶음을 먼저 고른다
    await link.click()
  }
  await page.goto('/owner')

  await open('발주', '재고')
  await page.getByRole('textbox', { name: '품목 이름' }).fill('쌀')
  await page.getByRole('textbox', { name: '단위' }).fill('20kg 포')
  await page.getByRole('button', { name: '더하기', exact: true }).click()
  await page.getByRole('textbox', { name: '쌀 남은 수량 (포)' }).fill('2')
  await page.getByRole('button', { name: '재고 저장' }).click()
  await expect.poll(() => db.called('save_owner_stock')[0]?.p_items).toEqual([{ name: '쌀', unit: '20kg 포', qty: 2, low: 1 }])

  await open('직원', '직원 현황')
  await page.getByRole('button', { name: '직원 더하기' }).first().click()
  await page.getByRole('textbox', { name: '이름 또는 부르는 이름' }).fill('민지')
  await page.getByRole('textbox', { name: '한 시간에 주는 돈(원)' }).fill('10000')
  await expect(page.getByText(/최저임금 .*보다 적어요/)).toBeVisible()
  await page.getByRole('textbox', { name: '한 시간에 주는 돈(원)' }).fill('11000')
  db.rpc.my_store_team = () => ({ staff: [{ id: 's1', name: '민지', role: '', payType: 'hour', pay: 11000, rest: 0 }], shifts: [], pays: [], stock: [], ledger: [] })
  await page.getByRole('button', { name: '저장하기' }).click()
  await expect.poll(() => db.called('save_owner_staff')[0]?.p_data).toMatchObject({ name: '민지', payType: 'hour', pay: 11000 })

  await expect(page.locator('.sup-row', { hasText: '민지' })).toBeVisible()
  await open('직원', '근태 달력')
  await page.getByRole('button', { name: '병가', exact: true }).click()
  await expect.poll(() => db.called('save_owner_mark')[0]).toMatchObject({ p_staff: 's1', p_kind: 'sick' })

  await open('개인', '내 일정')
  await page.getByRole('textbox', { name: '할 일' }).fill('세무 상담')
  await page.getByRole('button', { name: '일정 적기' }).click()
  await expect.poll(() => db.called('save_owner_event')[0]).toMatchObject({ p_title: '세무 상담', p_at: null })

  await open('가계부', '매출·지출 적기')
  await page.getByRole('textbox', { name: '카드(원)' }).fill('350000')
  await page.getByRole('button', { name: '적기', exact: true }).click()
  await expect.poll(() => db.called('save_owner_entry')[0]).toMatchObject({ p_category: 'card', p_amount: 350000 })
})

test('사장님이 우리 지역 지원사업을 보고 숨긴다', async ({ page, signIn, db }) => {
  await signIn({ user_type: 'owner' })
  db.tables.restaurants[1].owner_id = ME
  db.tables.owner_verifications = [{ id: 'v1', restaurant_id: 2, owner_id: ME, status: 'approved', updated_at: ago(1) }]
  const row = { org: '중소벤처기업부', sido: null, sigungu: null, field: '고용·창업', summary: '요약', target: '소상공인', due_text: '상시신청', due_end: null, url: 'https://plus.gov.kr/a', checked: '2026-01-01' }
  db.rpc.open_support_programs = () => [{ ...row, id: 'a', name: '노란우산 장려금' }]
  await page.goto('/owner')
  await page.getByRole('button', { name: '로그아웃' }).waitFor({ state: 'attached' })
  await page.evaluate(() => history.pushState({ usr: { view: 'support' }, key: 'sp' }, ''))
  await page.reload()
  await expect(page.getByText('노란우산 장려금')).toBeVisible()
  await page.getByRole('button', { name: '관심 없어요' }).click()
  await expect(page.getByText('노란우산 장려금')).toBeHidden()
  await page.getByRole('button', { name: '숨긴 1건 다시 보기' }).click()
  await expect(page.getByText('노란우산 장려금')).toBeVisible()
})

test('사장님이 말로 적고 확인해서 저장한다', async ({ page, signIn, db }) => {
  await signIn({ user_type: 'owner' })
  db.tables.restaurants[1].owner_id = ME
  db.tables.owner_verifications = [{ id: 'v1', restaurant_id: 2, owner_id: ME, status: 'approved', updated_at: ago(1) }]
  db.rpc.my_store_team = () => ({
    staff: [{ id: 's1', name: '민수', role: '홀', payType: 'hour', pay: 11000, start: '10:00', end: '16:00', rest: 30, contract: true, healthDue: null, leftOn: null }],
    shifts: [], pays: [], stock: [], ledger: [],
  })
  db.rpc.save_supply_order = () => null
  db.rpc.save_owner_shift = () => null
  db.rpc.delete_supply_order = () => null
  db.rpc.delete_owner_shift = () => null
  db.rpc.save_owner_event = () => null
  db.rpc.delete_owner_event = () => null

  await page.goto('/owner')
  await page.getByRole('button', { name: '말로 적기' }).click()
  await page.getByRole('textbox', { name: '적을 말' }).fill('양파 두 망 3만 원에 샀고, 민수는 오늘 11시에 나왔어. 냉장고 문 고쳐야 해.')
  await page.getByRole('button', { name: '나눠 적기' }).click()
  await expect(page.getByText('1망 15,000원으로 적어요')).toBeVisible()
  await expect(page.getByText('“냉장고 문 고쳐야 해”')).toBeVisible()
  expect(db.called('save_supply_order')).toHaveLength(0) // 누르기 전에는 저장하지 않는다
  await page.goBack() // 휴대폰의 뒤로 가기는 적던 화면으로 돌아온다
  await expect(page.getByRole('textbox', { name: '적을 말' })).toHaveValue(/양파 두 망/)
  await page.getByRole('button', { name: '나눠 적기' }).click()
  await page.getByRole('button', { name: '3건 저장하기' }).click()
  await expect.poll(() => db.called('save_supply_order')[0]?.p_items).toEqual([{ name: '양파', unit: '망', qty: 2, place: null, price: 15000 }])
  await expect.poll(() => db.called('save_owner_shift')[0]).toMatchObject({ p_staff: 's1', p_start: '11:00', p_end: '16:00', p_break: 30 })
  await expect.poll(() => db.called('save_owner_event')[0]).toMatchObject({ p_title: '냉장고 문 고쳐야 해', p_at: null })
  await page.getByRole('button', { name: '방금 저장한 것 되돌리기' }).click()
  await expect.poll(() => db.called('delete_supply_order')).toHaveLength(1)
  await expect.poll(() => db.called('delete_owner_shift')).toHaveLength(1)
  await expect.poll(() => db.called('delete_owner_event')).toHaveLength(1)
})

test('일기의 메뉴와 가격은 채워져 있고, 사진은 종류를 나눠 올려 모아 본다', async ({ page, signIn, db }) => {
  await signIn()
  const store = { ...db.tables.restaurants[1], shown: true }
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
  const entry = { id: 9, on: today, nth: 1, feeling: null, memo: null, menus: [], photos: [], store }
  db.rpc.store_board = () => ({ today: null, news: [], facts: { prices: [{ name: '갈치조림', price: 13000 }], tips: null } })
  db.rpc.my_diary = () => ({ today, oldest: today, entries: [entry] })
  db.rpc.my_photo_diary = () => (entry.photos.length ? [entry] : [])
  db.rpc.write_diary = (sent) => {
    const uploads = db.calls.filter((c) => c.name.endsWith('.jpg') && c.method === 'POST' && !c.body?.paths).map((c) => c.name)
    Object.assign(entry, { feeling: sent.p_feeling, memo: sent.p_memo, menus: sent.p_menus, photos: uploads.map((name) => `${ME}/${name}`) })
    return null
  }
  await page.goto('/diary')
  await page.getByRole('button', { name: '일기 쓰기' }).click()
  const sheet = page.getByRole('dialog', { name: '밥은 어땠어요?' })
  await expect(sheet).toContainText(store.store_name)
  await sheet.getByRole('button', { name: /갈치조림.*13,000원/ }).click()
  await expect(sheet.getByRole('textbox', { name: '갈치조림 가격' })).toHaveValue('13,000')
  await sheet.getByRole('button', { name: '메뉴 직접 적기' }).click()
  await sheet.getByRole('textbox', { name: '가격', exact: true }).fill('2000')
  await sheet.getByRole('button', { name: '일기에 남기기' }).click()
  await expect(page.getByText('가격만 적은 줄에 메뉴 이름을 적어 주세요.')).toBeVisible()
  expect(db.called('write_diary')).toEqual([])
  await sheet.getByRole('textbox', { name: '메뉴 이름' }).fill('공깃밥')
  await expect(sheet).toContainText('합계 15,000원')
  await sheet.locator('input[type=file]').nth(0).setInputFiles(PNG)
  await sheet.locator('input[type=file]').nth(1).setInputFiles(PNG)
  await expect(sheet.locator('.df-photos img')).toHaveCount(2)
  await sheet.getByRole('textbox', { name: /한 줄 남기기/ }).fill('국물이 시원했다')
  await sheet.getByRole('button', { name: '일기에 남기기' }).click()
  await expect(sheet).toBeHidden()
  expect(db.called('write_diary')).toEqual([{ p_id: 9, p_feeling: null, p_memo: '국물이 시원했다', p_menus: [{ name: '갈치조림', price: 13000 }, { name: '공깃밥', price: 2000 }] }])
  expect(entry.photos.map((path) => path.split('_')[1])).toEqual(['people', 'food'])
  await expect(page.locator('.di-memo')).toContainText('갈치조림13,000원')

  await page.getByRole('button', { name: '사진 모아 보기' }).click()
  await expect(page.locator('.pg li')).toHaveCount(2)
  await page.getByRole('button', { name: '음식과 메뉴' }).click()
  await expect(page.locator('.pg li')).toHaveCount(1)
  await page.locator('.pg li button').click()
  await expect(page.getByRole('dialog')).toContainText('국물이 시원했다')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('사진이 있는 기록을 지우면 사진부터 지운다', async ({ page, signIn, db }) => {
  await signIn()
  const store = { ...db.tables.restaurants[1], shown: true }
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
  db.files = [{ name: '9_food_a.jpg' }, { name: '91_food_b.jpg' }]
  db.rpc.my_diary = () => ({ today, oldest: today, entries: [{ id: 9, on: today, nth: 1, feeling: null, memo: null, menus: [], photos: [`${ME}/9_food_a.jpg`], store }] })
  db.rpc.remove_visit = () => null
  await page.goto('/diary')
  await page.getByRole('button', { name: '일기 고치기' }).click()
  await page.getByRole('button', { name: '이 기록 지우기' }).click()
  await confirmBox(page).getByRole('button', { name: '지우기' }).click()
  await expect.poll(() => db.called('remove_visit')).toEqual([{ p_id: 9 }])
  const removed = db.calls.findIndex((c) => c.method === 'DELETE')
  expect(db.calls[removed].body).toEqual({ prefixes: [`${ME}/9_food_a.jpg`] })
  expect(removed).toBeLessThan(db.calls.findIndex((c) => c.name === 'remove_visit'))
})
