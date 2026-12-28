// domains/admin/lib/usageFormat.js — 이용 분석 숫자와 이름을 읽기 쉽게 바꾸기

export const count = (n) => Number(n ?? 0).toLocaleString('ko-KR')

export function duration(seconds) {
  const s = Math.round(Number(seconds ?? 0))
  if (s < 60) return `${s}초`
  const m = Math.floor(s / 60)
  if (m < 60) return s % 60 ? `${m}분 ${s % 60}초` : `${m}분`
  return m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${Math.floor(m / 60)}시간`
}

export const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0)

/** '2026-12-22' → '12월 22일 (화)' */
export function dayLabel(day) {
  const d = new Date(`${day}T00:00:00Z`)
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${'일월화수목금토'[d.getUTCDay()]})`
}
export const dayShort = (day) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`

export const SCREEN_NAMES = {
  home: '홈 (지도 · 목록)', detail: '가게 상세', login: '로그인', signup: '가입 · 정보 입력', mypage: '마이페이지', owner: '사장님 화면',
}
/** 모니터링에서 부르는 이름 */
export const TARGET_NAMES = { site: '사이트', data: '식당 정보(DB)', login: '로그인', chat: 'AI 채팅' }
export const INCIDENT_NAMES = {
  site: '사이트가 열리지 않음', data: '식당 정보를 불러오지 못함', login: '로그인 서버 응답 없음', chat: 'AI 채팅 응답 없음',
  chat_failed: 'AI 채팅이 자주 답하지 못함', chat_limit: 'AI 채팅 한도의 80% 사용', errors: '앱 오류가 갑자기 늘어남', storage: '저장 공간의 80% 사용', restart: 'DB가 다시 켜짐',
}
export const PROBLEM_KINDS = { error: '앱 오류', crash: '화면 멈춤', server: '서버 오류' }

/** '12월 23일 오후 3:05' */
export const timeLabel = (at) => new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
export const megabytes = (bytes) => `${count(Math.round(bytes / 1024 / 1024))}MB`

export const LANG_NAMES = { en: '영어', 'zh-CN': '중국어 (간체)', 'zh-TW': '중국어 (번체)', ja: '일본어', vi: '베트남어' }
export const DEVICE_NAMES = { mobile: '휴대폰', tablet: '태블릿', desktop: 'PC' }

export const ACTION_NAMES = { directions: '길찾기', call: '전화', kakaomap: '카카오맵', reserve: '예약' }
export const REASON_NAMES = { chat: 'AI 채팅', health: '건강 정보 입력', owner: '가게 등록', mypage: '마이페이지 · 알림', direct: '바로 로그인' }

/** 기다린 시간은 분보다 크게 읽는다: '3일 4시간', '5시간', '12분' */
export function waited(seconds) {
  const m = Math.floor(Number(seconds ?? 0) / 60)
  if (m < 1) return '1분 미만'
  if (m < 60) return `${m}분`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}시간`
  return h % 24 ? `${Math.floor(h / 24)}일 ${h % 24}시간` : `${h / 24}일`
}

// 앞에서부터 맞는 것을 쓴다. 표에 없는 사이트는 주소를 그대로 보여 준다
const SOURCES = [
  [/^direct$/, '직접 방문 (주소 입력 · 즐겨찾기)'],
  [/^installed$/, '홈 화면에 설치한 앱'],
  [/^etc$/, '기타'],
  [/blog\.naver/, '네이버 블로그'],
  [/cafe\.naver/, '네이버 카페'],
  [/map\.naver|place\.naver/, '네이버 지도'],
  [/naver/, '네이버'],
  [/kakao/, '카카오톡'],
  [/daum/, '다음'],
  [/google/, '구글'],
  [/bing\./, '빙'],
  [/instagram/, '인스타그램'],
  [/facebook|^fb$/, '페이스북'],
  [/youtube|youtu\.be/, '유튜브'],
  [/threads/, '스레드'],
]

/** 같은 곳의 여러 주소(m.search.naver.com, naver.com)를 한 줄로 합친다 */
export function groupSources(rows) {
  const sums = new Map()
  for (const { key, count: n } of rows) {
    const name = SOURCES.find(([re]) => re.test(key))?.[1] ?? key
    sums.set(name, (sums.get(name) ?? 0) + n)
  }
  return [...sums].map(([name, n]) => ({ key: name, name, count: n })).sort((a, b) => b.count - a.count)
}

/** 많은 것 n개만 남기고 나머지는 '그 외'로 합친다 */
export function topWithRest(rows, n) {
  if (rows.length <= n + 1) return rows.map((r, i) => (i === n ? { ...r, rest: true } : r))
  const rest = rows.slice(n).reduce((sum, r) => sum + r.count, 0)
  return [...rows.slice(0, n), { key: 'rest', name: '그 외', count: rest, rest: true }]
}

/** 접속기록의 기기 이름: 'Windows · Chrome' */
export function deviceLabel(agent) {
  if (!agent) return '알 수 없는 기기'
  const pick = (list) => list.find(([pattern]) => pattern.test(agent))?.[1]
  const os = pick([[/iPhone|iPad/, 'iPhone · iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS/, 'Mac'], [/Linux|CrOS/, 'Linux']])
  const browser = pick([[/SamsungBrowser/, '삼성 인터넷'], [/Edg/, 'Edge'], [/Whale/, '웨일'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']])
  return [os, browser].filter(Boolean).join(' · ') || '브라우저가 아닌 프로그램'
}
