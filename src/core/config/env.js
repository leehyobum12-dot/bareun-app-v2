// src/core/config/env.js

/**
 * 환경 변수 중앙 관리
 *
 * [L-1 수정] OAuth 리디렉트 URL을 환경 변수로 분리
 * - 웹(PWA): VITE_OAUTH_REDIRECT_URL 미설정 시 window.location.origin 자동 사용
 * - Capacitor: .env에 VITE_OAUTH_REDIRECT_URL=bareunapp://callback 설정
 */
export const OAUTH_REDIRECT_URL =
  import.meta.env.VITE_OAUTH_REDIRECT_URL || window.location.origin

/**
 * Supabase URL / Anon Key
 * - supabase.js에서 직접 import.meta.env를 읽어도 되지만,
 *   환경 변수 접근을 이 파일로 통일하면 추후 검증 로직 추가 용이
 */
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

/**
 * AI 채팅을 보여 줄지 정한다. 채팅 화면과 약관의 AI 항목이 같은 값을 쓴다.
 * - VITE_AI_CHAT_ENABLED=true: 모두에게 보인다
 * - 주소 뒤에 ?ai-test=1: 그 탭에서만 보인다 (운영 주소에서 미리 써 보기, 로그인하고 돌아와도 유지)
 */
export const AI_CHAT_ENABLED = import.meta.env.VITE_AI_CHAT_ENABLED === 'true' || isTestTab('ai-test')

/**
 * 구글 애드센스. 값이 하나라도 비면 광고 코드를 부르지 않는다.
 * - 게시자 번호만 넣으면 사이트 확인용 표시(vite.config.js)만 나가고, 광고 단위 번호까지 넣어야 광고가 나온다
 * - 주소 뒤에 ?sponsor-test=1: 그 탭에서만 광고 자리를 빈 칸으로 보여 준다
 */
export const SPONSOR_CLIENT = import.meta.env.VITE_SPONSOR_CLIENT
export const SPONSOR_SLOT_LIST = import.meta.env.VITE_SPONSOR_SLOT_LIST
export const SPONSOR_SLOT_DETAIL = import.meta.env.VITE_SPONSOR_SLOT_DETAIL
// 광고를 시작하는 날(2027-01-15 형식). 처리방침에는 바로 나오고 광고는 이날부터 나와, 미리 알리는 기간을 둘 수 있다
export const SPONSOR_START = /^\d{4}-\d{2}-\d{2}$/.test(import.meta.env.VITE_SPONSOR_START ?? '') ? import.meta.env.VITE_SPONSOR_START : ''
export const SPONSOR_ENABLED = Boolean(SPONSOR_CLIENT && SPONSOR_SLOT_LIST && SPONSOR_SLOT_DETAIL && SPONSOR_START)
export const SPONSOR_PREVIEW = isTestTab('sponsor-test')

function isTestTab(name) {
  try {
    if (new URLSearchParams(window.location.search).get(name) === '1') sessionStorage.setItem(name, '1')
    return sessionStorage.getItem(name) === '1'
  } catch {
    return false // 저장소를 막아 둔 브라우저
  }
}

/**
 * 이용 기록을 모을 주소. 이 주소에서 열었을 때만 기록한다 (비우거나 off면 끔).
 * 개발 화면과 Vercel 미리보기가 방문으로 섞이지 않게 하고, 처리방침의 이용 기록 항목도 같은 값을 쓴다.
 */
const usageHost = import.meta.env.VITE_USAGE_HOST
export const USAGE_HOST = usageHost && usageHost !== 'off' ? usageHost : ''

/** 이용 기록을 시작하는 날(한국 시간). 처리방침의 시행일로도 쓰고, 그 전에는 기록하지 않고 미리 알리기만 한다 */
export const USAGE_START = import.meta.env.VITE_USAGE_START || '2026-12-30'
export const usageStarted = () => Date.now() >= Date.parse(`${USAGE_START}T00:00:00+09:00`)

/**
 * 화면을 보내는 회사. 처리방침의 수탁자로 쓴다. Cloudflare가 빌드하면 저절로 바뀐다(vite.config.js).
 * HOST_MOVE는 옮기는 날(2027-01-15 형식)이며, 옮기기 전 처리방침에 미리 알리는 글을 싣는다.
 */
export const ON_CLOUDFLARE = import.meta.env.VITE_HOST === 'cloudflare'
export const HOST_MOVE = /^\d{4}-\d{2}-\d{2}$/.test(import.meta.env.VITE_HOST_MOVE ?? '') ? import.meta.env.VITE_HOST_MOVE : ''

/**
 * 건강 정보 입력. 음식 정보가 확인된 식당이 없어 넣어도 걸러지는 곳이 없으므로 받지 않는다 (2026-12-23, 필요한 만큼만 모으기).
 * 다시 켜기 전에: 식당의 avoid_tags를 채우고, 필터에 쓰지 않는 질환(avoidTags.js에 기준이 없는 것)과 단계는 입력 화면에서 뺀다.
 */
export const HEALTH_INPUT_ENABLED = import.meta.env.VITE_HEALTH_INPUT_ENABLED === 'true'

/**
 * 가게 물건 거래(사장님끼리 쓰는 게시판). 메뉴와 처리방침 항목이 같은 값을 쓴다. DB에도 따로 열고 닫는 값이 있다(owner_market.sql).
 * 켜기 전에: 이용 규칙(marketRules.js)과 처리방침을 확정하고, 통신판매업 신고가 필요한지 확인한다.
 */
export const OWNER_MARKET_ENABLED = import.meta.env.VITE_OWNER_MARKET === 'true'

/*
 * 사장님 이야기(사장님끼리 별명으로 글을 나누는 게시판). 메뉴와 처리방침 항목이 같은 값을 쓴다. DB에도 따로 열고 닫는 값이 있다(owner_talk.sql).
 * 켜기 전에: 이용 규칙(talkRules.js)과 처리방침을 확정하고, 신고를 볼 사람을 정한다.
 */
export const OWNER_TALK_ENABLED = import.meta.env.VITE_OWNER_TALK === 'true'

/**
 * 사장님 소식 넓히기와 사장님 팔로우. 화면과 처리방침 항목이 같은 값을 쓴다. DB에도 따로 끄고 켜는 스위치(app_switches의 feed)가 있다(owner_feed.sql).
 * 켜는 차례는 README.md의 "사장님 소식과 팔로우 켜기"
 */
export const OWNER_FEED_ENABLED = import.meta.env.VITE_OWNER_FEED === 'true'

/**
 * 친구와 채팅. 메뉴와 처리방침 항목이 같은 값을 쓴다. DB에도 친구와 채팅을 따로 열고 닫는 값이 있다(friends.sql).
 * 켜기 전에: 처리방침과 이용 규칙을 확정하고, 신고를 볼 사람을 정한다. 순서는 README '친구와 채팅 켜기'
 */
export const FRIENDS_ENABLED = import.meta.env.VITE_FRIENDS === 'true'
