// 오늘 여기 어때요(식당)와 메뉴 고르기: 돌리기와 투표
import { cards, expect, test } from './app.js'

const ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'

/** 투표 하나를 가진 서버. 다른 사람(민지)이 첫 번째를 골라 두었다 */
function withBallot(db, options) {
  let mine = null
  const ballot = () => ({ options, until: null, votes: [{ name: '민지', choices: [1], mine: false }, ...(mine ? [mine] : [])] })
  db.rpc.start_group_pick = () => ID
  db.rpc.group_pick = ballot
  db.rpc.vote_group_pick = ({ p_choices, p_name }) => {
    mine = p_choices.length ? { name: p_name, choices: p_choices, mine: true } : null
    return ballot()
  }
}

const openMenu = async (page) => {
  await page.goto('/')
  await page.getByRole('button', { name: '메뉴 투표 · 돌리기' }).click()
  await expect(page).toHaveURL(/\/menu$/)
}

test('고른 음식에서 돌리고, 나온 음식의 식당을 본다', async ({ page }) => {
  await openMenu(page)
  const spin = page.getByRole('button', { name: '돌리기' })
  await page.getByRole('checkbox', { name: '국밥·탕·면' }).check()
  await expect(spin).toBeDisabled() // 하나만 고르면 돌릴 것이 없다
  await page.getByRole('checkbox', { name: '회·해산물' }).check()
  await spin.click()
  await expect(page.getByRole('status').filter({ hasText: '나왔어요' })).toHaveText(/^(국밥·탕·면|회·해산물) 나왔어요\.$/)
  const soup = (await page.locator('.mn-result strong').textContent()) === '국밥·탕·면'
  await page.getByRole('button', { name: '이 음식 식당 보기' }).click()
  await expect(cards(page)).toHaveCount(2)
  await expect(cards(page).filter({ hasText: soup ? '바른국밥' : '애월갈치' })).toBeVisible()
  // 돌아오면 나온 음식이 그대로 있다
  await page.goBack()
  await expect(page.getByRole('button', { name: '다시 돌리기' })).toBeVisible()
})

test('메뉴 투표를 만들고 투표한다', async ({ page, db }) => {
  withBallot(db, 2)
  await openMenu(page)
  const start = page.getByRole('button', { name: '친구와 투표하기' })
  await page.getByRole('checkbox', { name: '고기', exact: true }).check()
  await expect(start).toBeDisabled()
  await page.getByRole('checkbox', { name: '일식' }).check()
  await start.click()
  await expect(page).toHaveURL(new RegExp(`/menu/${ID}#meat\\.sushi$`))
  expect(db.called('start_group_pick')).toEqual([{ p_options: 2 }]) // 무엇을 골랐는지는 보내지 않는다
  await expect(page.getByText('투표를 만들었어요').or(page.getByText('먹고 싶은 음식을 모두'))).toBeVisible()
  await page.getByRole('checkbox', { name: '고기 고르기' }).check()
  await page.getByLabel('이름이나 별명').fill('철수')
  await page.getByRole('button', { name: '투표하기' }).click()
  await expect(page.getByText('2표 · 민지, 철수')).toBeVisible()
  await expect(page.getByText('가장 많이 골랐어요')).toBeVisible()
  await page.goto('/menu')
  await expect(page.getByRole('link', { name: '고기, 일식' })).toBeVisible()
})

test('잘린 메뉴 투표 링크는 새로 고르게 한다', async ({ page }) => {
  await page.goto(`/menu/${ID}#meat.sus`)
  await expect(page.getByText('링크가 잘렸거나 올바르지 않아요')).toBeVisible()
  await page.getByRole('button', { name: '새로 고르기' }).click()
  await expect(page).toHaveURL(/\/menu$/)
})

test('식당 고르기와 메뉴 고르기를 오가고, 식당 투표도 된다', async ({ page, db }) => {
  withBallot(db, 3)
  await page.goto('/today')
  await page.getByRole('link', { name: '메뉴 고르기' }).click()
  await expect(page.getByRole('heading', { name: '오늘 뭐 먹을까요?' })).toBeVisible()
  await page.getByRole('link', { name: '식당 고르기' }).click()
  await page.getByRole('button', { name: '친구와 고르기' }).click()
  await expect(page).toHaveURL(/\/pick\//)
  await page.getByRole('checkbox').nth(1).check()
  await page.getByRole('button', { name: '투표하기' }).click()
  await expect(page.getByText('1표 · 이름 없이 1명')).toBeVisible()
  await page.goto('/today')
  await expect(page.getByRole('heading', { name: '최근 투표' })).toBeVisible()
})
