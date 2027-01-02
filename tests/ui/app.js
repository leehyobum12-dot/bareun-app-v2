// 화면 시험이 함께 쓰는 것. 서버는 부르지 않고 이 파일이 지어낸 자료로 답한다
import { Buffer } from 'node:buffer'
import { test as base, expect } from '@playwright/test'

export { expect }

const SERVER = 'https://mock.supabase.co'
export const ME = '11111111-1111-4111-8111-111111111111'
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
export const PNG = {
  name: '서류.png', mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
}
export const ago = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString()

const store = (id, store_name, more) => ({
  id, store_name, biz_type: '한식', phone: null, naver_url: null, province: '제주특별자치도', sigungu: '제주시', region: '제주시 애월읍', si: '제주시', emd: '애월읍',
  road_name: `제주특별자치도 제주시 애월읍 애월로 ${id}`, lot_num: `제주특별자치도 제주시 애월읍 애월리 ${id}`, lat: 33.46 + id / 1000, lng: 126.33 + id / 1000,
  main_menu: '갈치조림', food_kind: '회·해산물', store_kind: 'solo', est_sodium_mg: null, is_measurable: false, certs: '안심식당', avoid_tags: null, business_days: null, open_time: null, close_time: null, closed_days: null,
  is_verified: true, is_closed: false, owner_id: null, ...more,
})
const stores = () => [
  store(1, '바른국밥', { main_menu: '소머리국밥', food_kind: '국밥·탕·면', store_kind: 'chain', certs: '{나트륨줄이기,안심식당}' }),
  store(2, '애월갈치', { phone: '064-123-4567' }),
  store(3, '한라면옥', { biz_type: '분식', main_menu: '고기국수', food_kind: '국밥·탕·면', store_kind: null }),
  store(4, '서귀밥상', { sigungu: '서귀포시', region: '서귀포시 성산읍', si: '서귀포시', emd: '성산읍', road_name: '제주특별자치도 서귀포시 성산읍 성산로 4', lat: 33.43, lng: 126.91 }),
]

const BUS = {
  stops: { stops: [
    { city: '39', id: 'JEB1', name: '애월항', number: null, lat: 33.4625, lng: 126.3325, meters: 72 },
    { city: '39', id: 'JEB2', name: '애월리사무소', number: null, lat: 33.4631, lng: 126.3301, meters: 214 },
  ] },
  arrivals: { arrivals: [{ route: 'R202', number: '202', kind: '간선버스', seconds: 420, stops: 4, low: true }] },
  buses: { buses: [{ id: '제주1', order: 10, stop: '하귀', lat: 33.47, lng: 126.34 }] },
}

/** 고른 조건에 맞는 줄. 앱이 식당을 받을 때 쓰는 조건만 안다 */
function pick(rows, url) {
  const search = decodeURIComponent(url.search)
  const words = [...search.matchAll(/ilike\."?[%*]([^%*]+)[%*]/g)].map((m) => m[1])
  const sigungu = [...search.matchAll(/sigungu\.(?:in\.\(([^)]+)\)|eq\.("[^"]+"))/g)].flatMap((m) => (m[1] ?? m[2]).replaceAll('"', '').split(','))
  const from = Number(url.searchParams.get('offset') ?? 0)
  return rows.filter((row) => {
    for (const [key, value] of url.searchParams) {
      if (value.startsWith('eq.') && String(row[key]) !== value.slice(3)) return false
      if (value.startsWith('in.(') && !value.slice(4, -1).replaceAll('"', '').split(',').includes(String(row[key]))) return false
    }
    if (sigungu.length && !sigungu.includes(row.sigungu)) return false
    return !words.length || words.some((w) => Object.values(row).join(' ').includes(w))
  }).slice(from, from + Number(url.searchParams.get('limit') ?? 1000))
}

const regions = (rows) => Object.values(Object.groupBy(rows, (s) => s.sigungu)).map((list) => ({
  province: list[0].province, sigungu: list[0].sigungu, count: list.length,
  south: Math.min(...list.map((s) => s.lat)), north: Math.max(...list.map((s) => s.lat)), west: Math.min(...list.map((s) => s.lng)), east: Math.max(...list.map((s) => s.lng)),
}))

/** 서버가 가진 것. 시험마다 새로 만들고, 시험이 고칠 수 있다 */
function newServer() {
  const db = {
    calls: [], // 앱이 부른 것: { name, body }
    fail: new Set(), // 이 이름을 부르면 실패한다
    unknown: new Set(),
    files: [], // 보관함의 파일: { name }
    user: null,
    tables: { restaurants: stores(), profiles: [], user_health: [], owner_verifications: [], notifications: [], device_tokens: [], ai_chat_consents: [], standard_food_db: [] },
    rpc: {
      store_regions: () => regions(db.tables.restaurants),
      search_stores: ({ p_words: words, p_offset: from, p_limit: limit }) => db.tables.restaurants
        .filter((s) => words.every((same) => same.some((w) => Object.values(s).join(' ').includes(w)))).slice(from, from + limit),
      data_dates: () => ({ certs: '2026-12-21' }),
      store_visitors: () => ({}),
      store_covers: () => ({}),
      app_state: () => ({ off: {}, notices: [] }), stores_off_today: () => ({}), store_board: () => ({ today: null, news: [] }), store_events_now: () => [], stores_with_events: () => ({}), my_store_events: () => [],
      record_usage: () => null, record_health: () => null, local_list: () => [], my_feedback: () => [],
      my_stamps: () => ({ today: new Date().toISOString().slice(0, 10), keeper: false, saved: [], places: [], recent: [], together: [] }),
      my_store_desk: () => ({ today: null, news: [], dates: [], menus: [] }), my_supply_orders: () => [], recent_market_prices: () => [], recent_retail_prices: () => [],
      admin_menu_tips: () => [], admin_hour_tips: () => [], open_support_programs: () => [],
      store_feed: () => ({ owner: false, mine: false, following: false, posts: [] }), my_follows: () => ({ fresh: 0, stores: [], posts: [] }), my_store_news: () => ({ followers: 0, month: 0, posts: [] }),
      my_store_team: () => ({ staff: [], shifts: [], pays: [], stock: [], ledger: [] }),
      friend_board: () => ({ chat: false, name: null, ban: null, waiting: [], friends: [], blocks: [], reports: [] }),
      my_store_calendar: () => ({ marks: [], events: [] }),
    },
    called: (name) => db.calls.filter((c) => c.name === name).map((c) => c.body),
  }
  return db
}

const token = (claims) => ['{"alg":"HS256","typ":"JWT"}', JSON.stringify(claims), 'sig'].map((s) => Buffer.from(s).toString('base64url')).join('.')

async function answer(route, db) {
  const request = route.request()
  const url = new URL(request.url())
  const method = request.method()
  const send = (json, status = 200) => route.fulfill({ status, headers: CORS, json })
  if (method === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS })
  const [, area, , ...rest] = url.pathname.split('/')
  const name = rest.at(-1)
  let body = null
  try { body = request.postDataJSON() } catch { /* 사진처럼 JSON이 아닌 것 */ }
  db.calls.push({ name, body, method, search: decodeURIComponent(url.search) })
  if (db.fail.has(name)) return send({ message: '시험용 실패', code: 'X' }, 500)

  if (area === 'auth') return name === 'logout' ? route.fulfill({ status: 204, headers: CORS }) : send(db.user)
  if (area === 'storage') {
    if (Array.isArray(body?.paths)) return send(body.paths.map((path) => ({ path, error: null, signedURL: `/object/sign/x/${path}?token=1` })))
    if (method === 'GET') return route.fulfill({ status: 200, headers: CORS, contentType: 'image/png', body: PNG.buffer })
    if (method === 'DELETE') return send([])
    if (name === 'visit_photos') return send(db.files) // 폴더에 있는 파일 찾기
    return send(url.pathname.includes('/sign/') ? { signedURL: '/object/sign/x?token=1' } : { Key: 'k', path: 'x', Id: '1' })
  }
  if (area === 'functions') return send(name === 'bus' ? BUS[body?.action] ?? {} : { success: true })
  if (rest[0] === 'rpc') {
    if (db.rpc[name]) return send((await db.rpc[name](body ?? {})) ?? null)
    db.unknown.add(`rpc ${name}`)
    return send({ message: `no function ${name}` }, 404)
  }

  const rows = db.tables[name]
  if (!rows) { db.unknown.add(`table ${name}`); return send({ message: `no table ${name}` }, 404) }
  let found = pick(rows, url)
  if (method === 'POST') {
    found = [body].flat().map((row) => ({ ...row }))
    db.tables[name] = [...rows.filter((r) => !found.some((f) => f.id && f.id === r.id)), ...found]
  }
  if (method === 'PATCH') found.forEach((row) => Object.assign(row, body))
  if (method === 'DELETE') db.tables[name] = rows.filter((r) => !found.includes(r))
  if (name === 'owner_verifications') found = found.map((v) => ({ ...v, restaurants: db.tables.restaurants.find((s) => s.id === v.restaurant_id) }))
  if (!(request.headers().accept ?? '').includes('vnd.pgrst.object')) return send(found)
  return found[0] ? send(found[0]) : send({ code: 'PGRST116', message: 'no rows', details: 'The result contains 0 rows' }, 406)
}

/** 화면이 옆으로 밀리거나 글자가 세로로 눌리면 그 자리를 알려 준다 */
const brokenLayout = () => {
  const found = []
  if (document.documentElement.scrollWidth > innerWidth + 1) found.push(`화면이 옆으로 밀림 ${document.documentElement.scrollWidth} > ${innerWidth}`)
  for (const el of document.querySelectorAll('#root :is(button, a, p, strong, h1, h2, h3)')) {
    const box = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    if (!box.width || style.position === 'absolute' || el.closest('[aria-hidden=true], .maplibregl-map')) continue
    if (!el.children.length && el.textContent.trim().length > 3 && box.width < 26) found.push(`글자가 눌림: ${el.textContent.trim().slice(0, 20)}`)
  }
  return found
}

export const test = base.extend({
  db: [async ({ context, baseURL }, run) => {
    const db = newServer()
    await context.route((url) => url.origin !== baseURL && url.protocol.startsWith('http'), (route) =>
      new URL(route.request().url()).origin === SERVER ? answer(route, db) : route.abort()) // 바깥 자료는 받지 않는다
    await context.addInitScript(() => {
      localStorage.lang ??= 'ko'
      localStorage['intro-seen'] ??= '1'
      localStorage['home-scope'] ??= JSON.stringify({ scope: { kind: 'region', province: '제주특별자치도', sigungu: null }, recent: [] })
    })
    await run(db)
    expect([...db.unknown], '앱이 시험용 서버가 모르는 것을 불렀습니다. tests/ui/app.js에 답을 더해 주세요').toEqual([])
  }, { auto: true }],

  /** 로그인한 사람으로 시작한다: await signIn({ user_type: 'admin' }) */
  signIn: async ({ context, db }, run) => {
    await run(async (profile = {}, { aal = 'aal1', factors = [] } = {}) => {
      db.tables.profiles = [{ id: ME, email: 'me@example.test', nickname: '홍길동', provider: 'google', user_type: 'member', onboarding_completed: true, terms_agreed: true, ...profile }]
      db.user = { id: ME, aud: 'authenticated', role: 'authenticated', email: 'me@example.test', app_metadata: { provider: 'google', providers: ['google'] }, user_metadata: { name: '홍길동' }, created_at: ago(1000), factors }
      const exp = Math.floor(Date.now() / 1000) + 36_000
      const session = { access_token: token({ sub: ME, exp, role: 'authenticated', aal, session_id: 's1', amr: [] }), refresh_token: 'r', token_type: 'bearer', expires_in: 36_000, expires_at: exp, user: db.user }
      await context.addInitScript((s) => {
        if (sessionStorage.seeded) return // 로그아웃한 뒤 새로 열 때 다시 로그인시키지 않는다
        sessionStorage.seeded = '1'
        localStorage['sb-mock-auth-token'] = s
        localStorage['admin-active'] = String(Date.now())
      }, JSON.stringify(session))
    })
  },

  page: async ({ page }, run) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await run(page)
    expect(errors, '화면에서 오류가 났습니다').toEqual([])
    expect(await page.evaluate(brokenLayout), '화면 배치가 깨졌습니다').toEqual([])
  },
})

/** 휴대폰 홈은 밥상에서 음식을 먼저 묻는다. 고르지 않고 지도로 들어간다 */
export async function openMap(page) {
  await page.locator('.home').waitFor()
  const all = page.getByRole('button', { name: '지도 보기' }).and(page.locator('.m-table-all'))
  if (await all.count()) await all.click()
}
/** 지도가 먼저 보이고 목록은 접혀 있다 */
export async function openList(page) {
  await openMap(page)
  // 밥상에서 넘어온 직후에는 목록이 아직 없을 수 있다. 기다리지 않으면 접힌 채로 지나간다
  if (page.viewportSize().width < 1024) await page.locator('.sheet-toggle').waitFor()
  const closed = page.locator('.sheet-toggle[aria-expanded=false]')
  if (await closed.count()) await closed.click()
}
export const cards = (page) => page.locator(':is(.r-card, .m-row)')
export const confirmBox = (page) => page.locator('.confirm-card')
