// 외국어로 보는 손님: 여행 전, 한국에서, 한국어 주문 카드
import { cards, expect, test } from './app.js'

const inEnglish = (page) => page.addInitScript(() => { localStorage.lang = 'en' })
const phoneOnly = (project) => test.skip(project.name === 'PC', 'PC는 목록 위의 단추로 들어간다')

test.describe('해외에서 여는 손님', () => {
  test.use({ timezoneId: 'Asia/Tokyo' })
  test('여행 전 화면에서 그 도시의 한식당을 보고 지도로 연다', async ({ page, context }, { project }) => {
    phoneOnly(project)
    await inEnglish(page)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Taste Korea before you fly' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'City' })).toHaveValue('tokyo')
    await expect(page.getByRole('textbox')).toHaveCount(0)
    await page.getByRole('combobox', { name: 'City' }).selectOption('singapore')
    const opened = context.waitForEvent('page')
    await page.getByRole('button', { name: 'View NAE:UM on the map' }).click()
    await (await opened).close()
    // 고른 도시와 화면은 이 기기에 남는다
    await page.reload()
    await expect(page.getByRole('combobox', { name: 'City' })).toHaveValue('singapore')
    await page.getByRole('button', { name: 'In Korea' }).click()
    await page.reload()
    await expect(page.getByRole('button', { name: 'In Korea' })).toHaveAttribute('aria-pressed', 'true')
  })
})

test.describe('한국에서 여는 손님', () => {
  test.use({ timezoneId: 'Asia/Seoul' })
  test('가까운 식당과 음식을 바로 보고, 상세를 닫으면 홈으로 돌아온다', async ({ page }, { project }) => {
    phoneOnly(project)
    await inEnglish(page)
    await page.goto('/')
    await expect(cards(page)).toHaveCount(3)
    await cards(page).first().locator('.m-row-link').click()
    await expect(page).toHaveURL(/\/r\/\d+$/)
    await page.goBack()
    await expect(page.getByRole('button', { name: 'In Korea' })).toBeVisible()
    await page.getByRole('button', { name: 'Meat & BBQ', exact: true }).click()
    await expect(page.locator('.sheet-toggle')).toBeVisible()
    await expect(page.locator('.fr-home')).toHaveCount(0)
    await page.goBack()
    // 검색은 끊기지 않고 이어서 적힌다
    await page.getByRole('textbox').pressSequentially('Galchi')
    await expect(page.getByRole('textbox')).toHaveValue('Galchi')
  })

  test('지역을 고르지 않았으면 먼저 묻고, 전국을 고르면 지도로 간다', async ({ page }, { project }) => {
    phoneOnly(project)
    await inEnglish(page)
    await page.addInitScript(() => { if (!sessionStorage.once) { sessionStorage.once = '1'; localStorage.removeItem('home-scope') } })
    await page.goto('/')
    await expect(page.locator('.fr-home .where')).toBeVisible()
    await page.locator('.locate').click()
    await page.getByRole('dialog').getByRole('button', { name: /All of Korea|Nationwide|Korea/ }).first().click()
    await expect(page.locator('.fr-home')).toHaveCount(0)
    await page.goBack()
    await expect(page.locator('.fr-home')).toBeVisible()
  })
})

test('한국어 주문 카드에 고른 문장이 한국어로 크게 나온다', async ({ page }) => {
  await inEnglish(page)
  await page.goto('/order')
  const card = page.locator('.fr-card')
  await expect(card).toContainText('이거 하나 주세요.')
  await page.getByRole('button', { name: 'Less salty, please' }).click()
  await expect(card).toContainText('덜 짜게 해 주세요.')
  await page.getByRole('button', { name: 'One of these, please' }).click()
  await page.getByRole('button', { name: 'Less salty, please' }).click()
  await expect(card).toContainText('Pick a phrase below')
})

test('PC에서도 해외 한식당과 주문 카드로 들어간다', async ({ page }, { project }) => {
  test.skip(project.name !== 'PC', '휴대폰은 홈에 바로 나온다')
  await inEnglish(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Korean restaurants abroad' }).click()
  await expect(page).toHaveURL(/\/abroad$/)
  await page.goBack()
  await page.getByRole('button', { name: 'Order in Korean' }).click()
  await expect(page).toHaveURL(/\/order$/)
})

test('한국어로 보는 손님의 홈은 그대로다', async ({ page }, { project }) => {
  phoneOnly(project)
  await page.goto('/')
  await expect(page.locator('.m-table')).toBeVisible()
  await expect(page.locator('.fr-trip')).toHaveCount(0)
})

test('외국인 홈에서 문의로 가고, 로그인하지 않아도 이메일로 물어볼 수 있다', async ({ page }, { project }) => {
  phoneOnly(project)
  await inEnglish(page)
  await page.goto('/')
  await page.getByRole('link', { name: /Contact us/ }).click()
  await expect(page).toHaveURL(/\/help$/)
  const emailLinks = page.getByRole('link', { name: /@gmail\.com/ })
  await expect(emailLinks).toHaveCount(1)
  await expect(emailLinks).toBeVisible()
  await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeVisible()
})

test('소개의 외국인 칸에서 언어를 고르면 그 언어의 화면이 이어진다', async ({ page }, { project }) => {
  await page.addInitScript(() => { if (!sessionStorage.fresh) { sessionStorage.fresh = '1'; localStorage.removeItem('intro-seen') } })
  await page.goto('/')
  const entry = page.getByRole('region', { name: /외국인이신가요/ })
  await expect(entry.getByRole('button')).toHaveCount(5)
  await entry.getByRole('button', { name: '日本語' }).click()
  await expect(entry).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'まず味わいたい料理' }).getByRole('listitem').first()).toContainText('サムギョプサル')
  await page.getByRole('button', { name: 'お店を探す' }).first().click()
  await expect(page.locator('.home')).toBeVisible()
  if (project.name === 'PC') {
    await page.locator('.fdd').getByRole('button', { name: /韓定食/ }).click()
    await expect(page.locator('.fdd')).toBeVisible()
  } else {
    await expect(page.locator('.fdm')).toContainText('サムギョプサル')
    await expect(page.getByText('ご飯の器は持ち上げず')).toBeVisible()
  }
})

test('고른 언어에 따라 먼저 보이는 음식과 주문 문장이 다르다', async ({ page }) => {
  await page.addInitScript(() => { localStorage.lang = 'zh-TW' })
  await page.goto('/order')
  await expect(page.locator('.fr-phrases button').nth(1)).toHaveText('裡面有牛肉嗎？')
  await page.goto('/abroad')
  await expect(page.locator('.fr-dishes li').first()).toContainText('烤鰻魚')
})
