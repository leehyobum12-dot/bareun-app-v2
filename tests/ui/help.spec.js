// 도움말 챗봇과 문의로 넘기기
import { expect, test } from './app.js'

test('챗봇이 정해 둔 답을 보여 주고 그 화면으로 보낸다', async ({ page, db }) => {
  await page.goto('/help')
  await page.getByRole('button', { name: '식당 정보가 틀려요' }).click()
  await expect(page).toHaveURL(/\/help\/bot\?q=wrong$/)
  await expect(page.getByRole('log')).toContainText('‘정보가 달라요’를 눌러 알려 주세요')
  await expect(page.getByRole('log')).toContainText('자동 답변')
  await page.getByRole('button', { name: '해결됐어요' }).click()
  await expect(page.getByRole('log')).toContainText('다행이에요')

  await page.getByPlaceholder('궁금한 점을 적어 주세요').fill('내 사진이 허락 없이 쓰였어요')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '권리 침해 신고하기' }).click()
  await expect(page.getByRole('heading', { name: '권리 침해 신고' })).toBeVisible()
  // 적은 글은 서버로 보내지 않는다
  expect(JSON.stringify(db.calls)).not.toContain('허락')
})

test('모르는 질문은 적은 글을 문의 양식에 옮기고 직접 눌러야 보낸다', async ({ page, signIn, db }) => {
  await signIn()
  db.rpc.send_feedback = () => null
  await page.goto('/help/bot')
  await page.getByPlaceholder('궁금한 점을 적어 주세요').fill('어제 올린 사진이 안 보여요')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '이 내용으로 문의 남기기' }).click()
  await expect(page.getByRole('button', { name: '챗봇에게 물어보기' })).toHaveCount(0)
  await expect(page.getByLabel('무엇에 대한 문의인가요?')).toHaveValue('error')
  await expect(page.getByLabel(/^내용/)).toHaveValue('어제 올린 사진이 안 보여요')
  expect(db.called('send_feedback')).toEqual([])
  await page.getByRole('button', { name: '보내기' }).click()
  await expect(page.getByText('문의를 받았습니다')).toBeVisible()
  expect(db.called('send_feedback')).toMatchObject([{ p_kind: 'inquiry', p_reason: 'error', p_body: '어제 올린 사진이 안 보여요' }])
  // 다시 열면 비어 있다
  await page.reload()
  await expect(page.getByLabel(/^내용/)).toHaveValue('')
})

test('로그인이 안 되는 사람에게는 이메일을 알려 준다', async ({ page }) => {
  await page.goto('/help/bot?q=login')
  await expect(page.getByRole('link', { name: /@gmail\.com/ })).toBeVisible()
  await expect(page.getByRole('button', { name: '아니요, 문의할게요' })).toHaveCount(0)
})

test('챗봇과 문의를 오가도 뒤로 가기로 빠져나온다', async ({ page, signIn }) => {
  await signIn()
  const back = page.getByRole('button', { name: '뒤로' })
  const path = () => page.evaluate(() => location.pathname)
  // 챗봇 주소로 바로 들어온 사람
  await page.goto('/help/bot')
  await back.click()
  await expect(page).toHaveURL(/\/help$/)
  await back.click()
  await expect.poll(path).toBe('/')
  // 마이페이지에서 들어와 챗봇에서 문의하러 간 사람
  await page.goto('/mypage')
  await page.getByRole('button', { name: '신고 · 문의' }).click()
  await page.getByRole('button', { name: '챗봇에게 물어보기' }).click()
  await page.getByRole('button', { name: '문의 남기기' }).click()
  await expect(page).toHaveURL(/\/help$/)
  await expect(page.getByLabel(/^내용/)).toBeVisible()
  await back.click()
  await expect(page).toHaveURL(/\/mypage$/)
})
