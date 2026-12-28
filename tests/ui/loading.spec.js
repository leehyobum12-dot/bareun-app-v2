// 느린 인터넷에서 기다리는 화면
import { expect, openMap, test } from './app.js'

const never = () => new Promise(() => {})
const waiting = (page) => page.getByRole('status').filter({ hasText: '불러오는 중이에요.' })

test('앱 코드를 받기 전에도 첫 그림이 보인다', async ({ page }) => {
  await page.route(/\/assets\/index-.*\.js/, never)
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.locator('.boot-bowl')).toBeVisible()
})

test('화면 코드가 늦으면 누르자마자 다음 화면의 자리를 보여 준다', async ({ page, signIn }) => {
  await signIn()
  await page.route(/\/assets\/Diary-.*\.js/, never)
  await page.goto('/stamps')
  await page.getByRole('button', { name: /밥 일기/ }).click()
  await expect(waiting(page)).toBeAttached()
  await expect(page.getByRole('heading', { name: '내 밥도장' })).toHaveCount(0)
})

test('오래 걸리면 알려 주고, 더 걸리면 다시 시도할 수 있다', async ({ page, db, signIn }) => {
  await signIn()
  const answer = db.rpc.my_stamps
  let asked
  const request = new Promise((resolve) => { asked = resolve })
  db.rpc.my_stamps = () => { asked(); return never() }
  await page.clock.install()
  await page.goto('/stamps')
  await request // 화면 코드를 받는 동안의 안내가 아니라, 도장 목록을 기다리는 안내를 본다
  await expect(waiting(page)).toBeAttached()
  await page.clock.runFor(4_500)
  await expect(page.getByText('조금 오래 걸리고 있어요.')).toBeVisible()
  await page.clock.runFor(8_000)
  await expect(page.getByText('인터넷이 느리거나 끊긴 것 같아요.')).toBeVisible()
  db.rpc.my_stamps = answer
  await page.getByRole('button', { name: '다시 시도' }).click()
  await expect(page.getByRole('heading', { name: '모은 도장' })).toBeVisible()
})

test('지도가 늦으면 그 자리에 기다리는 그림이 보이고, 준비되면 사라진다', async ({ page }) => {
  let go
  const held = new Promise((resolve) => { go = resolve })
  await page.route(/\/assets\/StoreMap-.*\.js/, async (route) => { await held; await route.continue() })
  await page.goto('/')
  await openMap(page)
  await expect(page.getByText('지도를 펼치고 있어요')).toBeVisible()
  go()
  await expect(page.locator('.store-map-canvas[data-ready]')).toBeAttached()
  await expect(page.locator('.map-wait')).toBeHidden()
})

test('가게 정보가 늦으면 창을 먼저 열고, 그동안에도 닫을 수 있다', async ({ page }) => {
  await page.route(/\/rest\/v1\/restaurants/, never)
  await page.goto('/r/3')
  const sheet = page.getByRole('dialog', { name: '가게 정보' })
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: '닫기' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page).toHaveURL(/\/$/)
})
