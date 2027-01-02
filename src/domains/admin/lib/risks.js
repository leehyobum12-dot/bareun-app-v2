// domains/admin/lib/risks.js — 문제 예측: 무엇이 언제 막힐지, 막히면 어떻게 되는지, 무엇을 하면 되는지
//
// 숫자는 DB의 admin_risks가 세고(supabase/sql/risk_forecast.sql) 판단은 모두 여기서 한다.
// 한도는 2026년 12월에 각 회사 문서에서 확인한 무료 요금제 기준이다. 요금제를 바꾸면 여기도 고친다.
import { count, megabytes, percent, timeLabel, waited } from './usageFormat.js'

const MB = 1024 * 1024
const DAY = 86_400_000
export const DB_LIMIT = 500 * MB
export const FILE_LIMIT = 1024 * MB

const SUPABASE_USAGE = { label: 'Supabase 사용량 보기', href: 'https://supabase.com/dashboard/org/_/usage' }
const SUPABASE_PLAN = { label: 'Supabase 요금제 보기', href: 'https://supabase.com/dashboard/org/_/billing' }
const VERCEL_USAGE = { label: 'Vercel 사용량 보기', href: 'https://vercel.com/dashboard/usage' }
const SUPABASE_STATUS = { label: 'Supabase 장애 안내', href: 'https://status.supabase.com' }
const VERCEL_STATUS = { label: 'Vercel 장애 안내', href: 'https://www.vercel-status.com' }
const STATUS = { label: '모니터링 보기', to: '/admin/status' }
const SWITCHES = { label: '기능 끄러 가기', to: '/admin/notices' }
const notice = (body) => ({ label: '손님에게 공지 쓰기', to: '/admin/notices', state: { notice: body } })

/* ── 1. 지금 숫자로 보는 문제 ── */
const LEVELS = ['bad', 'warn', 'none', 'good']
export const LEVEL_NAMES = { bad: '지금 준비', warn: '미리 볼 것', none: '아직 모름', good: '여유 있음' }

/**
 * 최근 7일의 늘어난 빠르기로 며칠 뒤 한도에 닿는지. 기록이 사흘보다 짧으면 perDay가 null, 늘지 않으면 left가 null
 * @param {{ day: string }[]} days 날짜순
 */
export function forecast(days, key, limit) {
  const rows = days.slice(-8)
  if (!rows.length) return null
  const [first, last] = [rows[0], rows.at(-1)]
  const span = (Date.parse(last.day) - Date.parse(first.day)) / DAY
  const used = last[key]
  const perDay = span >= 3 ? (used - first[key]) / span : null
  const left = used >= limit ? 0 : perDay > 0 ? Math.floor((limit - used) / perDay) : null
  return { used, limit, share: used / limit, perDay, left }
}

const spaceLevel = ({ share, left }) =>
  (share >= 0.8 || (left != null && left <= 14) ? 'bad' : share >= 0.5 || (left != null && left <= 60) ? 'warn' : 'good')
const spaceNear = ({ used, limit, share, perDay, left }) => {
  const now = `${megabytes(limit)} 가운데 ${megabytes(used)}(${Math.round(share * 100)}%)를 썼어요.`
  if (left === 0) return `${now} 한도를 넘었어요.`
  if (perDay == null) return `${now} 얼마나 빨리 느는지는 사흘 치 기록이 쌓이면 나와요.`
  if (left == null || left > 365) return `${now} 최근 일주일 동안 거의 늘지 않았어요.`
  return `${now} 최근 일주일은 하루에 약 ${megabytes(perDay)}씩 늘었고, 이 빠르기면 약 ${count(left)}일 뒤에 가득 차요.`
}

const TABLE_NAMES = {
  restaurants: '식당 정보', pipeline_candidates: '앱에 넣을 식당 후보', spatial_ref_sys: '지도 좌표 기준', licensed_stores: '음식점 영업 자료',
  usage_visits: '방문 기록', store_facts: '메뉴와 영업시간', monitor_checks: '점검 기록', app_problems: '앱 오류 기록', access_log: '개인정보 조회 기록',
}
function dbSpace({ days, tables }) {
  const f = forecast(days, 'db', DB_LIMIT)
  if (!f) return null
  return {
    key: 'db', name: 'DB 저장 공간이 가득 차는 문제', level: spaceLevel(f), near: spaceNear(f),
    facts: [
      tables.length > 0 && `가장 많이 차지하는 것: ${tables.map((t) => `${TABLE_NAMES[t.name] ?? t.name} ${megabytes(t.bytes)}`).join(', ')}`,
      f.left > 0 && '식당을 한꺼번에 넣은 날이 섞이면 실제보다 빨리 차는 것으로 나와요.',
    ],
    effect: '한도를 넘긴 채로 두면 Supabase가 메일로 알린 뒤 요청을 막을 수 있어요. 그러면 식당 정보와 로그인이 모두 멈춰요.',
    todo: [
      '아래 단추로 내용을 복사해 Claude에게 보내고, 지워도 되는 자료를 먼저 찾아 달라고 하세요.',
      '정리해도 모자라면 Supabase Pro(월 25달러부터)로 올리세요. DB 8GB까지 쓸 수 있어요.',
    ],
    links: [SUPABASE_USAGE, SUPABASE_PLAN],
  }
}
function fileSpace({ days }) {
  const f = forecast(days, 'files', FILE_LIMIT)
  return f && {
    key: 'files', name: '올린 파일 공간이 가득 차는 문제', level: spaceLevel(f), near: spaceNear(f), facts: [],
    effect: '한도를 넘긴 채로 두면 사장님이 심사 서류를 올릴 수 없고, 다른 요청까지 막힐 수 있어요.',
    todo: ['내용을 복사해 Claude에게 보내고, 오래된 수집 원본부터 정리해 달라고 하세요.'], links: [SUPABASE_USAGE],
  }
}

const RESTART_DAYS = 3
function restart({ started_at: at }, now) {
  const age = now - Date.parse(at)
  const recent = age < RESTART_DAYS * DAY
  return {
    key: 'restart', name: 'DB가 잠깐 끊기는 문제', level: recent ? 'warn' : 'good',
    near: recent ? `${timeLabel(at)}에 DB가 다시 켜졌어요. 일부러 다시 켠 적이 없다면 그때 1~2분쯤 끊겼을 수 있어요.` : `${waited(age / 1000)}째 끊기지 않고 켜져 있어요.`,
    facts: [], effect: '다시 켜지는 동안 식당 목록, 로그인, 관리자 화면이 모두 열리지 않아요.',
    todo: [
      '식당을 한꺼번에 넣거나 전체를 훑는 작업은 손님이 적은 새벽에, 나눠서 해 달라고 하세요.',
      '작업하지 않은 때에도 자주 끊기면 서버가 작다는 뜻이에요. Supabase에서 서버 크기를 올리는 것을 생각하세요.',
    ],
    links: [SUPABASE_STATUS, STATUS],
  }
}

const TIME_LIMITS = { anon: 3000, authenticated: 8000 } // DB가 요청을 끊는 시간 (ms)
const WHO = { anon: '비회원', authenticated: '회원' }
const REQUEST_NAMES = {
  restaurants: '식당 목록과 검색', search_stores: '전국 검색', local_list: '동네 손맛 목록', store_regions: '지역별 식당 수', store_board: '가게 상세', app_state: '공지 확인',
  stores_off_today: '오늘 쉬는 식당', profiles: '내 정보', user_health: '건강 정보', my_stamps: '밥도장', group_pick: '같이 고르기',
}
const seconds = (ms) => (ms < 100 ? '0.1초 미만' : `${(ms / 1000).toFixed(1)}초`)
function slowRequests({ slow }) {
  const base = {
    key: 'slow', name: '화면이 느려지다 안 열리는 문제', facts: [], links: [STATUS],
    effect: `식당과 손님이 늘면 같은 요청도 오래 걸려요. 비회원은 ${TIME_LIMITS.anon / 1000}초, 회원은 ${TIME_LIMITS.authenticated / 1000}초를 넘기면 그 화면이 열리지 않아요.`,
    todo: ['내용을 복사해 Claude에게 보내고, 가장 느린 것부터 빠르게 고쳐 달라고 하세요.'],
  }
  if (!slow) return { ...base, level: 'none', near: '요청이 걸린 시간을 읽지 못했어요.' }
  if (!slow.length) return { ...base, level: 'none', near: 'DB가 다시 켜진 뒤로 아직 요청이 적어요.' }
  const rows = slow.map((s) => ({ ...s, usual: s.usual_ms / TIME_LIMITS[s.role], worst: s.worst_ms / TIME_LIMITS[s.role] }))
    .sort((a, b) => b.worst - a.worst)
  const level = rows.some((r) => r.usual >= 0.7) ? 'bad' : rows.some((r) => r.usual >= 0.3 || r.worst >= 0.5) ? 'warn' : 'good'
  const label = (r) => `${REQUEST_NAMES[r.name] ?? r.name}(${WHO[r.role]})`
  const top = rows[0]
  return {
    ...base, level,
    near: `가장 오래 걸린 것은 ${label(top)}의 ${seconds(top.worst_ms)}예요. 끊기는 시간 ${TIME_LIMITS[top.role] / 1000}초의 ${Math.round(top.worst * 100)}%이고, 보통은 ${seconds(top.usual_ms)} 걸려요.`,
    facts: rows.slice(1, 4).map((r) => `${label(r)}: 가장 느릴 때 ${seconds(r.worst_ms)}, 보통 ${seconds(r.usual_ms)}`),
  }
}

function connections({ connections: used, max_connections: limit }) {
  const share = used / limit
  return {
    key: 'connections', name: '접속이 한꺼번에 몰리는 문제', level: share >= 0.8 ? 'bad' : share >= 0.6 ? 'warn' : 'good',
    near: `지금 DB 연결 ${count(limit)}개 가운데 ${count(used)}개를 쓰고 있어요.`, facts: [],
    effect: '연결을 다 쓰면 새 요청이 기다리다 실패해요. 손님에게는 불러오는 중만 보여요.',
    todo: ['홍보를 크게 하기 전에 Claude에게 부하 시험을 부탁하세요.', '손님이 많은 때에 무거운 작업을 돌리지 마세요.'], links: [STATUS],
  }
}

const PER_PERSON = 20 // 한 사람의 하루 질문 (ai-chat 함수)

function chat({ days }) {
  const rows = days.filter((d) => d.chat_limit)
  if (!rows.length) return null
  const top = rows.reduce((a, b) => (b.chat / b.chat_limit > a.chat / a.chat_limit ? b : a))
  const share = top.chat / top.chat_limit
  return {
    key: 'chat', name: 'AI 채팅의 하루 한도를 다 쓰는 문제', level: share >= 0.8 ? 'bad' : share >= 0.5 ? 'warn' : 'good',
    near: `최근 2주에 가장 많이 쓴 날이 하루 ${count(top.chat_limit)}개 가운데 ${count(top.chat)}개(${percent(top.chat, top.chat_limit)}%)예요.`,
    facts: [`한 사람이 하루 ${PER_PERSON}개까지 물을 수 있어, ${Math.ceil(top.chat_limit / PER_PERSON)}명이 다 쓰면 모두 못 쓰게 돼요.`],
    effect: '한도를 다 쓰면 다음 날 오전 9시까지 AI 채팅이 답하지 않아요. 식당 찾기는 그대로 돼요.',
    todo: ['자주 차면 한도를 늘릴지 정하세요. 무료 사용량을 넘으면 돈이 들 수 있어요.'], links: [{ label: 'AI 채팅 이용 보기', to: '/admin/chat' }],
  }
}

const RECORD_CAP = 3000 // 24시간에 받는 새 방문 (supabase/sql/usage_stats.sql)

function visits({ visits: total, visit_days: days, day_visits: today }, { onCloudflare = false } = {}) {
  const base = {
    key: 'visits', name: '손님이 늘어 무료 한도를 넘는 문제', links: [SUPABASE_USAGE, ...(onCloudflare ? [] : [VERCEL_USAGE])],
    facts: [
      today >= RECORD_CAP && `최근 24시간 방문이 기록 한도 ${count(RECORD_CAP)}건에 닿았어요. 실제 방문은 더 많을 수 있어요.`,
      '실제로 쓴 자료 양과 요청 수는 여기서 읽을 수 없어 방문 수로 어림해요. 정확한 값은 아래 사용량에서 보세요.',
    ],
    todo: ['아래 "손님이 늘면 무엇부터 막힐까"에서 지금보다 많은 숫자를 눌러 보고, 먼저 막히는 것부터 준비하세요.'],
  }
  const capped = today >= RECORD_CAP
  if (!days && !capped) return { ...base, level: 'none', near: '방문 기록이 하루 치 쌓이면 나와요.', effect: '한도를 넘으면 사이트나 식당 정보가 멈출 수 있어요.' }
  const perDay = capped ? Math.max(today, Math.round(total / (days || 1))) : Math.round(total / days)
  const first = trafficAt(perDay, { onCloudflare })[0]
  return {
    ...base, level: capped || first.share >= 0.8 ? 'bad' : first.share >= 0.4 ? 'warn' : 'good',
    near: `최근 하루 방문은 약 ${count(perDay)}회예요. 가장 먼저 닿는 한도는 ${first.name}이고, 하루 약 ${count(first.max)}회부터 넘어요.`, effect: first.effect,
  }
}

/** 급한 것부터. 값이 없는 것은 뺀다 */
export function findRisks(data, { now = Date.now(), ...options } = {}) {
  return [dbSpace(data), restart(data, now), slowRequests(data), visits(data, options), connections(data), chat(data), fileSpace(data)]
    .filter(Boolean)
    .map((risk) => ({ ...risk, facts: risk.facts.filter(Boolean) }))
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
}

/** Claude에게 그대로 붙여 넣을 글 */
export const askText = ({ name, near, facts, effect }) => [
  '바른인증식당 관리자 화면의 문제 예측에서 본 내용이야. 원인을 확인하고, 손님에게 문제가 생기기 전에 해결해 줘.',
  `문제: ${name}`, `지금: ${near}`, ...facts.map((f) => `참고: ${f}`), `그냥 두면: ${effect}`,
].join('\n')

/* ── 2. 손님이 늘면 무엇부터 막히는지 ── */
/** 계산에 쓴 가정. 화면에도 그대로 적는다 */
export const ASSUMED = {
  requests: 54, // 처음 온 손님 한 명이 받는 화면 파일 수 (2026-12-25에 잼)
  newShare: 0.5, // 방문 가운데 처음 온 손님
  kilobytes: 130, // 방문 한 번에 받는 식당 자료 (첫 화면 13KB와 지역 하나의 목록 최대 118KB)
  perChat: 20, // 이만큼 방문할 때마다 AI 채팅 질문 하나
  busyHour: 0.1, // 하루 방문 가운데 가장 붐비는 한 시간의 몫
  minutes: 3, // 한 번 방문해서 쓰는 시간
}
export const VISIT_STEPS = [100, 500, 1000, 3000, 10_000, 50_000]

/** max: 하루 방문이 이 수를 넘으면 막힌다. monthly: 한 달 치를 나눠 쓰는 한도라 며칠은 버틴다 */
const CAPS = [
  {
    key: 'vercel', name: '화면을 보내는 Vercel', limit: '한 달 요청 100만 번', monthly: true, max: 1_000_000 / 30 / (ASSUMED.requests * ASSUMED.newShare),
    effect: '넘으면 최대 30일 동안 앱이 열리지 않을 수 있어요.', fix: '준비해 둔 Cloudflare로 옮기면 이 한도가 없어져요. 홍보하기 전에 옮기세요.',
  },
  {
    key: 'egress', name: 'DB에서 받는 자료 양', limit: '한 달 5GB', monthly: true, max: 5_000_000 / 30 / ASSUMED.kilobytes,
    effect: '넘긴 채로 두면 식당 정보와 로그인이 막힐 수 있어요.', fix: 'Supabase Pro(월 25달러부터)로 올리면 250GB까지 돼요. 식당 목록을 덜 받게 고치는 방법도 있어요.',
  },
  {
    key: 'chat', name: 'AI 채팅', limit: '하루 질문 150개', max: 150 * ASSUMED.perChat,
    effect: '다음 날 오전 9시까지 AI 채팅만 답하지 않아요.', fix: '한도를 늘리거나, 붐비는 날에는 공지로 미리 알리세요.',
  },
  {
    key: 'record', name: '방문 기록', limit: '24시간에 새 방문 3,000건', max: 3000,
    effect: '손님은 그대로 쓸 수 있어요. 통계에만 실제보다 적게 나와요.', fix: 'DB에 남은 공간을 확인한 뒤 Claude에게 한도를 늘려 달라고 하세요.',
  },
  {
    key: 'crowd', name: '동시에 쓰는 사람', limit: '시험에서 확인한 300명', max: 300 / ((ASSUMED.busyHour * ASSUMED.minutes) / 60),
    effect: '화면이 느려지고 일부 요청이 실패할 수 있어요.', fix: 'Supabase의 서버 크기를 올리고, 그 전에 부하 시험을 다시 하세요.',
  },
]

/** 하루 방문이 perDay일 때 한도마다 얼마나 차는지. 먼저 막히는 것부터 */
export function trafficAt(perDay, { onCloudflare = false } = {}) {
  return CAPS.filter((c) => !(onCloudflare && c.key === 'vercel')).map((c) => {
    const share = perDay / c.max
    return { ...c, max: Math.round(c.max), share, lasts: c.monthly && share > 1 ? Math.max(1, Math.floor(30 / share)) : null }
  }).sort((a, b) => b.share - a.share)
}

/* ── 3. 상황별로 할 일 ── */
/** now: 지금 바로 할 일, before: 미리 해 둘 일. DB가 멈추면 공지도 나오지 않으므로 그런 때에는 공지를 권하지 않는다 */
export const SITUATIONS = [
  {
    key: 'crowd', name: '방송이나 SNS로 손님이 갑자기 몰릴 때',
    sign: '이용 분석의 방문이 갑자기 늘고, 모니터링의 응답 시간이 길어져요.',
    now: ['식당을 넣는 작업이나 큰 정리 작업을 멈추세요.', 'AI 채팅이 많이 쓰이면 잠시 꺼서 한도를 아끼세요.', '느려졌다면 공지를 올려 손님에게 알리세요.'],
    before: ['홍보 날짜를 정하면 며칠 전에 위의 표에서 그날 방문 수를 눌러 보고, 100%를 넘는 것부터 준비하세요.'],
    links: [STATUS, SWITCHES, notice('지금 많은 분이 찾아 주셔서 화면이 조금 느릴 수 있어요. 잠시 뒤 다시 열어 주세요.')],
  },
  {
    key: 'down', name: '사이트가 아예 열리지 않을 때',
    sign: '"사이트가 열리지 않아요" 알림이 오거나, 다른 휴대폰에서도 열리지 않아요.',
    now: ['Vercel에 장애 안내가 있는지 보세요. 있으면 기다리면 돼요.', '방금 앱을 배포했다면 Claude에게 바로 앞 배포로 되돌려 달라고 하세요.', '둘 다 아니면 한 달 한도를 넘었는지 Vercel에서 온 메일을 확인하세요.'],
    before: ['Cloudflare로 옮겨 두면 한 달 한도로 멈추는 일이 없어져요.'],
    links: [VERCEL_STATUS, STATUS],
  },
  {
    key: 'db', name: '앱은 열리는데 식당이 나오지 않을 때',
    sign: '"식당 정보를 불러오지 못하고 있어요" 알림이 와요. 관리자 화면도 함께 열리지 않을 수 있어요.',
    now: ['2~3분 기다려 보세요. DB가 다시 켜지는 중일 수 있어요.', 'Supabase에 장애 안내가 있는지 보세요.', '10분이 지나도 그대로면 Claude에게 알리세요. 이때는 공지도 손님에게 나오지 않아요.'],
    before: ['위 목록에서 DB 저장 공간과 느린 요청이 "여유 있음"인지 일주일에 한 번 보세요.', 'DB가 통째로 멈추면 앱 알림도 가지 않아요. 바깥에서 하는 점검은 하루 몇 번만 돌아 늦을 수 있어요.'],
    links: [SUPABASE_STATUS, SUPABASE_USAGE],
  },
  {
    key: 'deploy', name: '앱을 고친 뒤 오류가 늘 때',
    sign: '"앱 오류가 갑자기 늘었어요" 알림이 오고, 모니터링의 앱 오류에 같은 문구가 반복돼요.',
    now: ['모니터링의 앱 오류 목록을 찍어 Claude에게 보여 주고, 바로 앞 배포로 되돌릴지 물어보세요.', '한 기능에서만 나면 그 기능만 잠시 끄세요.'],
    before: ['큰 변경은 손님이 적은 때에 배포하고, 10분 동안 모니터링을 보세요.'],
    links: [STATUS, SWITCHES],
  },
  {
    key: 'abuse', name: '장난이나 가짜 요청이 몰릴 때',
    sign: '신고, 추천, 투표, 메뉴 제보가 짧은 시간에 비슷한 내용으로 쌓여요.',
    now: ['몰리는 기능만 끄세요. 이미 받은 것은 그대로 남아요.', '사이트 전체가 느리면 Claude에게 Vercel의 Attack Mode를 켤지 물어보세요. DB로 바로 오는 요청은 이것으로 막히지 않아요.'],
    before: ['기능마다 하루에 받을 수 있는 수가 정해져 있어요. 새 기능을 만들 때도 한도를 함께 만들어 달라고 하세요.'],
    links: [SWITCHES, { label: '신고 · 문의 보기', to: '/admin/feedback' }],
  },
  {
    key: 'account', name: '관리자 계정을 다른 사람이 쓴 것 같을 때',
    sign: '"처음 보는 곳에서 관리자 화면에 들어왔어요" 알림이 오거나, 하지 않은 일이 작업 기록에 있어요.',
    now: ['보안 화면에서 "다른 기기 모두 로그아웃"을 누르세요.', '로그인에 쓰는 구글이나 카카오의 비밀번호를 바꾸세요.', '작업 기록을 보고 바뀐 식당 정보를 되돌리세요.'],
    before: ['Supabase, Vercel, GitHub, Cloudflare 계정에도 두 단계 인증을 켜 두세요.'],
    links: [{ label: '보안 보기', to: '/admin/security' }, { label: '작업 기록 보기', to: '/admin/log' }],
  },
  {
    key: 'wrong', name: '틀린 식당 정보로 손님이 헛걸음할 때',
    sign: '문을 닫았거나 전화번호가 다르다는 신고가 늘어요.',
    now: ['신고에서 근거를 확인하고, 문을 닫은 곳이면 숨기세요. 잘못 숨겨도 되돌릴 수 있어요.'],
    before: ['모니터링의 식당 자료가 "오래됐어요"로 바뀌면 수집하는 PC가 켜져 있는지 보세요.'],
    links: [{ label: '신고 · 문의 보기', to: '/admin/feedback' }, { label: '식당 관리', to: '/admin/places' }],
  },
]
