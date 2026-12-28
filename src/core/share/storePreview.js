// core/share/storePreview.js — 식당 링크를 카카오톡 같은 곳에 보내면 그 식당의 이름과 주소가 미리보기에 나오게 한다
// Vercel(middleware.js)과 Cloudflare(cloudflare/worker.js)가 함께 쓴다. 미리보기를 만드는 프로그램에게만 바꿔 보낸다.

const PREVIEW_AGENT = /kakaotalk-scrap|facebookexternalhit|Facebot|Twitterbot|Slackbot|Discordbot|TelegramBot|WhatsApp|LinkedInBot|line-poker|Daum|Yeti/i
const SITE = 'https://bareun-restaurant.shop'

/** 미리보기를 바꿔야 하는 요청이면 식당 번호, 아니면 null */
export function previewStoreId(request) {
  const id = new URL(request.url).pathname.match(/^\/r\/(\d{1,12})\/?$/)?.[1]
  return id && request.method === 'GET' && PREVIEW_AGENT.test(request.headers.get('user-agent') ?? '') ? id : null
}

const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** index.html의 제목, 설명, 주소를 그 식당의 것으로 바꾼다 */
export function previewHtml(html, store) {
  const title = escape(`${store.store_name} — 바른인증식당`)
  const address = store.road_name || [store.province, store.sigungu, store.emd].filter(Boolean).join(' ')
  const about = escape([address, store.main_menu].filter(Boolean).join(' · '))
  const set = (page, property, value) => page.replace(new RegExp(`(<meta property="og:${property}" content=")[^"]*(")`), (_, head, tail) => head + value + tail)
  const page = set(set(html, 'title', title), 'description', about)
  return page.replace('</head>', () => `<meta property="og:url" content="${SITE}/r/${Number(store.id)}" />\n</head>`)
}

/**
 * 공개 식당 하나. 비회원이 화면에서 읽는 것과 같은 권한으로 읽는다.
 * config는 빌드할 때 만든 /share-config.json의 { url, key }
 */
async function readStore(id, { url, key }) {
  const columns = 'id,store_name,road_name,province,sigungu,emd,main_menu'
  const res = await fetch(`${url}/rest/v1/restaurants?id=eq.${id}&is_verified=eq.true&is_closed=eq.false&select=${columns}`, {
    // DB는 비회원의 요청을 우리 앱 주소에서 온 것만 받는다 (supabase/sql/anon_origin_guard.sql)
    headers: { apikey: key, Authorization: `Bearer ${key}`, Origin: SITE },
    signal: AbortSignal.timeout(3000),
  })
  if (!res.ok) throw new Error(`restaurants ${res.status}`)
  return (await res.json())[0]
}

/**
 * 식당 링크의 미리보기 화면. 아무것도 돌려주지 않으면 평소 화면을 보내면 된다.
 * load(path)는 빌드한 파일을 읽는다
 */
export async function storePreview(request, load) {
  const id = previewStoreId(request)
  if (!id) return
  try {
    const [config, page] = await Promise.all([load('/share-config.json'), load('/')])
    const store = await readStore(id, await config.json())
    if (!store) return
    return new Response(previewHtml(await page.text(), store), {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
    })
  } catch (error) {
    console.error('[storePreview] 식당 미리보기를 만들지 못해 평소 화면을 보냅니다.', error)
  }
}
