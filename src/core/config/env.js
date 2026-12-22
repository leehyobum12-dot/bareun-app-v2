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
 * 광고 제거 이용권
 * - VITE_PASS_ENABLED=true: 이용권 화면과 이용 기간 확인을 켠다 (DB와 pass-pay 함수를 먼저 준비한다)
 * - VITE_TOSS_CLIENT_KEY: 토스페이먼츠 클라이언트 키(주문서형, test_gck_/live_gck_). 공개해도 되는 키다.
 *   판매만 멈출 때는 이 값만 비운다. 이미 산 사람의 이용 기간은 그대로 유지된다
 */
export const PASS_ENABLED = import.meta.env.VITE_PASS_ENABLED === 'true'
export const TOSS_CLIENT_KEY = import.meta.env.VITE_TOSS_CLIENT_KEY || ''

/**
 * 이용 기록을 모을 주소. 이 주소에서 열었을 때만 기록한다 (비우거나 off면 끔).
 * 개발 화면과 Vercel 미리보기가 방문으로 섞이지 않게 하고, 처리방침의 이용 기록 항목도 같은 값을 쓴다.
 */
const usageHost = import.meta.env.VITE_USAGE_HOST
export const USAGE_HOST = usageHost && usageHost !== 'off' ? usageHost : ''

/** 이용 기록을 시작하는 날(한국 시간). 처리방침의 시행일로도 쓰고, 그 전에는 기록하지 않고 미리 알리기만 한다 */
export const USAGE_START = import.meta.env.VITE_USAGE_START || '2026-12-30'
export const usageStarted = () => Date.now() >= Date.parse(`${USAGE_START}T00:00:00+09:00`)
