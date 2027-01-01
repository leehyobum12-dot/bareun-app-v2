// 로그인하지 않은 손님
import { cards, expect, openList, openMap, test } from './app.js'

test('홈에서 식당을 찾는다', async ({ page, db }) => {
  await page.goto('/')
  await openList(page)
  await expect(cards(page)).toHaveCount(4)
  await page.getByRole('textbox', { name: '식당 검색' }).fill('갈치')
  await expect(cards(page).filter({ hasText: '애월갈치' })).toBeVisible()
  await expect(cards(page).filter({ hasText: '한라면옥' })).toHaveCount(0)
  await page.getByRole('textbox', { name: '식당 검색' }).fill('없는식당이름')
  await expect(page.getByText('검색 결과가 없어요').first()).toBeVisible()
  expect(db.called('store_regions').length).toBeGreaterThan(0)
})

test('휴대폰은 밥상에서 음식을 고르고 뒤로 가면 다시 고른다', async ({ page }, { project }) => {
  test.skip(project.name === 'PC', 'PC는 목록 위의 단추로 고른다')
  await page.goto('/')
  const title = page.getByRole('heading', { name: '오늘은 뭐 드실래요?' })
  await page.locator('.m-table').getByRole('button', { name: '국밥·탕·면' }).click()
  await expect(cards(page)).toHaveCount(2)
  await expect(title).toHaveCount(0)
  // 상세를 닫으면 밥상이 아니라 보던 목록으로 돌아온다
  await cards(page).filter({ hasText: '바른국밥' }).locator('.m-row-link').click()
  await expect(page).toHaveURL(/\/r\/1$/)
  await page.goBack()
  await expect(cards(page)).toHaveCount(2)
  await page.goBack()
  await expect(title).toBeVisible()
  // 고르던 음식은 비워지고, 검색은 이어서 적을 수 있다
  await page.getByRole('textbox', { name: '식당 검색' }).pressSequentially('갈치')
  await expect(page.getByRole('textbox', { name: '식당 검색' })).toHaveValue('갈치')
  await expect(cards(page).filter({ hasText: '한라면옥' })).toHaveCount(0)
  await expect(cards(page).filter({ hasText: '애월갈치' })).toBeVisible()
})

test('목록 끝의 링크로 가이드와 처리방침을 연다', async ({ page }) => {
  await page.goto('/')
  await openList(page)
  const links = page.getByRole('navigation', { name: '사이트 안내' })
  // 아래에 붙어 있는 AI 입력창에 가리면 누를 수 없어 실패한다
  await links.getByRole('link', { name: '식당 정보 가이드' }).click()
  await expect(page).toHaveURL(/\/guide$/)
  await page.goBack()
  await openList(page)
  await links.getByRole('link', { name: '개인정보처리방침' }).click()
  await expect(page).toHaveURL(/\/privacy$/)
})

test('지역을 바꾼다', async ({ page }) => {
  await page.goto('/')
  await openList(page)
  await page.locator('.locate').click()
  await page.getByRole('dialog').getByRole('button', { name: /서귀포시/ }).click()
  await expect(page.locator('.locate')).toContainText('서귀포시')
  await openList(page)
  await expect(cards(page)).toHaveCount(1)
  await expect(cards(page)).toContainText('서귀밥상')
})

test('조건 이름을 펼쳐 여러 개를 겹쳐 고른다', async ({ page }, { project }) => {
  const phone = project.name === '휴대폰'
  await page.goto('/')
  await openMap(page)
  const controls = page.locator('.home-controls')
  const group = (name) => controls.locator('[aria-expanded]').filter({ hasText: name })
  const chip = (name) => controls.locator('[aria-pressed]').filter({ hasText: name })
  // 펼치기 전에도 무엇을 고르는 곳인지 이름이 보인다
  for (const name of ['음식', '가게 종류', '인증']) await expect(group(name)).toBeInViewport({ ratio: 1 })
  if (phone) {
    await expect(chip('고기')).toHaveCount(0)
    await group('음식').click()
  }
  await chip('국밥·탕·면').click()
  if (phone) await expect(controls.getByRole('button', { name: '2곳 보기' })).toBeVisible()
  // 같은 묶음에서 더 고르면 식당이 늘고, 다른 묶음을 고르면 줄어든다
  await chip('회·해산물').click()
  await expect(chip('국밥·탕·면')).toHaveAttribute('aria-pressed', 'true')
  if (phone) await expect(controls.getByRole('button', { name: '4곳 보기' })).toBeVisible()
  else await expect(cards(page)).toHaveCount(4)
  await group('가게 종류').click()
  await chip('체인점').click()
  if (phone) await controls.getByRole('button', { name: '1곳 보기' }).click()
  await openList(page)
  await expect(cards(page)).toHaveCount(1)
  await expect(cards(page)).toContainText('바른국밥')
  // 확실하지 않은 가게(한라면옥)는 둘 다 골라도 나오지 않는다
  if (phone) await group('가게 종류').click()
  await chip('개인 식당').click()
  await expect(cards(page)).toHaveCount(3)
  await controls.getByRole('button', { name: '선택 지우기' }).last().click()
  await expect(cards(page)).toHaveCount(4)
  await expect(cards(page).filter({ hasText: '한라면옥' }).locator('.kind-tag')).toHaveCount(0)
})

test('휴대폰에서 펼친 조건은 뒤로 가기나 바깥을 누르면 닫힌다', async ({ page }, { project }) => {
  test.skip(project.name === 'PC', 'PC는 목록 위에서 접고 편다')
  await page.goto('/')
  await openMap(page)
  const panel = page.locator('.m-filter-panel')
  await page.locator('.m-filter').filter({ hasText: '인증' }).click()
  await panel.getByRole('button', { name: '모범음식점' }).click()
  await panel.getByRole('button', { name: '안심식당' }).click()
  await page.locator('.m-filter').filter({ hasText: '음식' }).first().click()
  await expect(panel.getByRole('heading')).toHaveText('음식')
  await page.goBack()
  await expect(panel).toHaveCount(0)
  await expect(page.locator('.m-filter').filter({ hasText: '인증' })).toContainText('2')
  await page.locator('.m-filter').filter({ hasText: '인증' }).click()
  await page.locator('.m-filter-back').click({ position: { x: 20, y: 640 } })
  await expect(panel).toHaveCount(0)
  await expect(page.locator('.m-filter')).toHaveCount(3)
})

test('식당 상세를 열고 닫는다', async ({ page }) => {
  await page.goto('/')
  await openList(page)
  await cards(page).filter({ hasText: '애월갈치' }).locator(':is(.r-card-link, .m-row-link)').click()
  await expect(page).toHaveURL(/\/r\/2$/)
  await expect(page.locator('.rd-scroll')).toContainText('갈치조림')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/$/)
})

test('상세에서 지정의 뜻을 펼쳐 보고 틀린 정보를 알린다', async ({ page }, { project }) => {
  await page.goto('/r/1')
  await expect(page.locator('.rd-scroll')).toContainText('나트륨 줄이기 실천음식점')
  if (project.name === '휴대폰') {
    await expect(page.locator('.rd-actions button')).toHaveText(['보내기', '길찾기'])
    await page.getByRole('button', { name: '공공 지정 2개를 확인했어요' }).click()
    await expect(page.getByText('나트륨 줄이기에 참여해 지정받은 곳이에요.')).toBeVisible()
  }
  await expect(page.getByRole('button', { name: '카카오맵' })).toBeVisible()
  await page.getByRole('button', { name: '정보가 달라요' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(2)
})

test('앱 안에서 가는 길을 찾고 입체 지도를 평면으로 바꾼다', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 33.4632, longitude: 126.3105, accuracy: 10 })
  await page.goto('/r/2')
  await page.locator('.rd-actions').getByRole('button', { name: '길찾기' }).click()
  await expect(page.getByRole('heading', { name: '애월갈치 가는 길' })).toBeVisible()
  await expect(page.locator('.map-locate')).toBeHidden()
  const car = page.getByRole('button', { name: /^자동차 .*분/ })
  const walk = page.getByRole('button', { name: /^도보 .*분/ })
  await expect(car).toHaveAttribute('aria-pressed', 'true')
  await walk.click()
  await expect(walk).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('보통 걸음으로 걸을 때의 예상 시간이에요.')).toBeVisible()
  const open = page.getByRole('button', { name: '꺾는 곳 보기' }) // 휴대폰은 눌러야 펼쳐진다
  if (await open.count()) await open.click()
  await page.locator('.rt-steps').getByRole('button', { name: /^출발/ }).click()
  await page.getByRole('button', { name: '평면으로 보기' }).click()
  await expect(page.getByRole('button', { name: '입체로 보기' })).toBeVisible()
  await page.getByRole('button', { name: '길찾기 닫기' }).click()
  await expect(page.locator('.rd-scroll')).toContainText('갈치조림')
})

test('출발할 곳을 이름으로 찾아 바꾸고 내 위치로 되돌린다', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 33.4632, longitude: 126.3105, accuracy: 10 })
  const asked = []
  page.on('request', (r) => asked.push(decodeURIComponent(r.url())))
  await page.goto('/r/2')
  await page.locator('.rd-actions').getByRole('button', { name: '길찾기' }).click()
  await expect(page.getByText('내 위치에서 출발')).toBeVisible()
  await page.getByRole('button', { name: '출발지 바꾸기' }).click()
  const search = page.getByRole('searchbox', { name: '출발할 곳 찾기' })
  await search.fill('없는이름쀍')
  await expect(page.getByText('찾는 곳이 없어요.')).toBeVisible()
  await search.fill('제주공항')
  await page.getByRole('button', { name: /^제주국제공항 ?제주특별자치도 제주시$/ }).click()
  await expect(page.getByText('제주국제공항에서 출발')).toBeVisible()
  await expect(page.getByRole('button', { name: /^자동차 .*분/ })).toBeVisible()
  expect(asked.filter((url) => url.includes('제주공항') || url.includes('쀍'))).toEqual([]) // 적은 글자는 밖으로 보내지 않는다
  await page.getByRole('button', { name: '내 위치로' }).click()
  await expect(page.getByText('내 위치에서 출발')).toBeVisible()
})

test('가게 근처 정류장에 올 버스와 버스가 있는 자리를 보여 준다', async ({ page, context, db }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 33.4632, longitude: 126.3105, accuracy: 10 })
  await page.goto('/r/2')
  await page.locator('.rd-actions').getByRole('button', { name: '길찾기' }).click()
  await page.getByRole('button', { name: '버스', exact: true }).click()
  const line = page.getByRole('button', { name: /^202/ })
  await expect(line).toContainText('7분 뒤')
  await expect(page.getByText(/가게까지 걸어서 .*분/)).toBeVisible()
  await expect(line).toContainText('정류장 4개 전')
  await line.click()
  await expect(line).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('지도에 202번 버스 1대가 보여요.')).toBeVisible()
  await page.getByRole('button', { name: /^애월리사무소/ }).click()
  await expect(page.getByRole('button', { name: /^애월리사무소/ })).toHaveAttribute('aria-expanded', 'true')
  const asked = db.calls.filter((c) => c.name === 'bus').map((c) => c.body)
  expect(asked[0]).toEqual({ action: 'stops', store: 2 }) // 손님 위치는 보내지 않는다
  expect(JSON.stringify(asked)).not.toMatch(/33\.46|126\.31/)
  db.fail.add('bus')
  await page.goto('/')
  await page.goto('/r/2')
  await page.locator('.rd-actions').getByRole('button', { name: '길찾기' }).click()
  await page.getByRole('button', { name: '버스', exact: true }).click()
  await expect(page.getByText('버스 정보를 불러오지 못했어요.')).toBeVisible({ timeout: 15_000 })
})

test('없는 식당 주소는 안내한다', async ({ page }) => {
  await page.goto('/r/99999')
  await expect(page.getByText('식당을 찾을 수 없습니다.').first()).toBeVisible()
})

test('회원만 쓰는 화면은 로그인으로 보낸다', async ({ page }) => {
  await page.goto('/mypage')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('button', { name: /카카오로 시작하기/ })).toBeVisible()
  await page.goto('/admin')
  await expect(page).not.toHaveURL(/\/admin/)
})

test('식당을 받지 못하면 없다고 하지 않고 실패했다고 알린다', async ({ page, db }) => {
  db.fail.add('restaurants')
  await page.goto('/')
  await openList(page)
  await expect(page.locator('.toast.error').first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('조건에 맞는 식당이 없어요')).toHaveCount(0)
})

test.describe('처음 온 손님', () => {
  test.beforeEach(({ context }) => context.addInitScript(() => {
    if (sessionStorage.fresh) return
    sessionStorage.fresh = '1'
    localStorage.removeItem('lang')
    localStorage.removeItem('intro-seen')
  }))

  test('앱 소개를 보고 시작하면 다음부터는 바로 식당이 열린다', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('안심되는 밥상')
    await expect(page.getByText('전국 인증 식당 4곳')).toBeVisible()
    await expect(page.getByRole('button', { name: /^카카오/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^구글/ })).toBeVisible()
    await page.getByRole('button', { name: '식당 찾아보기' }).click()
    await expect(page.locator('.home')).toBeVisible()
    await page.reload()
    await expect(page.locator('.home')).toBeVisible()
  })

  test('AI에게 묻는 모습을 보고 가입으로 넘어간다', async ({ page }) => {
    await page.goto('/')
    await page.locator('.ai-stage').scrollIntoViewIfNeeded()
    await expect(page.getByText('함께 나눠 드시기 좋은 한식으로 골랐어요.')).toBeVisible()
    // 질문마다 다른 특징을 보여 준다
    await page.getByRole('button', { name: '동네를 정해서' }).click()
    await expect(page.locator('.ai-map')).toContainText('콩나물국밥')
    await expect(page.getByText('질문에 동네를 적으면 그 동네에서 찾아요.')).toBeVisible()
    await page.getByRole('button', { name: '덜 짠 국물 요리' }).click()
    await expect(page.locator('.ai-certs').getByText('나트륨 줄이기 실천음식점').first()).toBeVisible()
    await page.locator('.wm-ai, .wd-ai').getByRole('button', { name: 'AI에게 물어보기' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('AI 채팅은')
  })

  test('앱의 특징 그림은 화면에 들어올 때 움직이고 다시 볼 수 있다', async ({ page }) => {
    await page.goto('/')
    const stamps = page.locator('.fd').filter({ hasText: '다녀올수록 밥상이 푸짐해져요' })
    const lastDish = stamps.locator('.fd-table span').last()
    await expect(stamps.locator('.fd-scene')).not.toHaveClass(/on/)
    await stamps.scrollIntoViewIfNeeded()
    await expect(stamps.locator('.fd-scene')).toHaveClass(/on/)
    await expect(lastDish).toHaveCSS('opacity', '1')
    await stamps.getByRole('button', { name: /다시 보기/ }).click()
    await expect(lastDish).toHaveCSS('opacity', '0')
  })

  test('아직 쓸 수 없는 기능은 소개하지 않고, 가이드를 읽고 돌아올 수 있다', async ({ page }) => {
    await page.goto('/')
    const guides = page.getByRole('region', { name: '식당 정보 가이드' })
    await expect(guides.getByRole('listitem')).toHaveCount(3)
    await expect(page.locator('.fd').filter({ hasText: '내 건강에 맞지 않는 곳은 빼고 봐요' })).toHaveCount(0)
    await guides.getByRole('link', { name: /인증 네 가지는/ }).click()
    await expect(page).toHaveURL(/\/guide\/certified-restaurants-comparison$/)
    await expect(page.getByRole('region', { name: '참고한 자료' }).getByRole('link').first()).toHaveAttribute('href', /^https:\/\//)
    await page.getByRole('link', { name: '바른인증식당', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('안심되는 밥상')
  })

  test('사장님 라운지 소개에서 가게 등록으로 넘어간다', async ({ page }) => {
    await page.goto('/')
    const lounge = page.getByRole('region', { name: '사장님이라면 라운지를 써 보세요' })
    await expect(lounge.locator('.fd')).toHaveCount(3)
    await lounge.getByRole('button', { name: '가게 등록하기' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('가게를 등록하려면')
  })

  test('소개 화면에서 언어를 바꾼다', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /Change language/ }).click()
    await expect(page.getByRole('menuitemradio', { name: '한국어' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await page.getByRole('button', { name: /Change language/ }).click()
    await page.getByRole('menuitemradio', { name: 'English' }).click()
    await expect(page).toHaveTitle('Bareun Certified Restaurants')
    await page.getByRole('button', { name: 'Find restaurants' }).click()
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
  })

  test('식당 링크로 들어오면 소개가 끼어들지 않는다', async ({ page }) => {
    await page.goto('/r/2')
    await expect(page.locator('.rd-scroll')).toContainText('갈치조림')
    await page.keyboard.press('Escape')
    await expect(page.locator('.home')).toBeVisible()
    await expect(page.getByRole('button', { name: '식당 찾아보기' })).toHaveCount(0)
  })

  test.describe('일본어 기기', () => {
    test.use({ locale: 'ja-JP' })
    test('기기의 언어로 시작한다', async ({ page }) => {
      await page.goto('/')
      await expect(page.getByRole('button', { name: 'お店を探す' })).toBeVisible()
    })
  })
})

test('PC 목록에서 가리킨 식당은 묶음 안에 있어도 지도에 핀으로 보인다', async ({ page }, { project }) => {
  test.skip(project.name !== 'PC', '휴대폰에는 가리키는 동작이 없다')
  await page.goto('/')
  await page.locator('.store-map-canvas[data-ready]').waitFor()
  const map = page.locator('.store-map-canvas canvas')
  const look = async () => (await map.screenshot()).toString('base64')
  // 지도가 다 그려져 더 바뀌지 않을 때까지 기다린다
  const settle = async () => {
    let last
    await expect.poll(async () => { const now = await look(); const same = now === last; last = now; return same }, { intervals: [500] }).toBe(true)
    return last
  }
  const card = cards(page).filter({ hasText: '바른국밥' }) // 가까운 세 곳이 한 묶음이다
  await card.scrollIntoViewIfNeeded()
  const before = await settle()
  await card.hover()
  await expect.poll(look).not.toBe(before)
  await page.mouse.move(700, 40)
  await expect.poll(look).toBe(before)
})

test('PC는 상세를 연 채 머리말과 지도를 쓴다', async ({ page }, { project }) => {
  test.skip(project.name !== 'PC', '휴대폰 상세는 화면을 덮는 창이다')
  await page.goto('/')
  await cards(page).filter({ hasText: '애월갈치' }).locator('.r-card-link').click()
  const panel = page.getByRole('dialog', { name: '애월갈치' })
  await expect(panel.locator('.d-top').getByRole('button', { name: '단골' })).toBeVisible()
  await expect(panel.locator('.rd-actions button')).toHaveText(['길찾기', '다녀왔어요'])
  await page.getByRole('button', { name: '확대' }).click()
  await page.getByRole('button', { name: '로그인' }).click({ trial: true })
  // 다른 식당으로 바꿔 봐도 닫으면 바로 목록으로 돌아간다
  await panel.getByRole('button', { name: '애월갈치 상세 닫기' }).click()
  await expect(page).toHaveURL(/\/$/)
})
