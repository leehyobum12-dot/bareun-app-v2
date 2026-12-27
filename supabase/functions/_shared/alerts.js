// supabase/functions/_shared/alerts.js — 관리자 알림에 넣을 글
//
// 무엇이, 언제부터, 손님에게 어떤 일이고, 무엇을 하면 되는지를 적는다.
// 슬랙은 바깥 서비스이므로 횟수와 화면 이름만 쓰고, 오류 문구나 회원 정보는 넣지 않는다.
export const SITE = 'https://bareun-restaurant.shop'
const MB = 1024 * 1024
const DB_LIMIT = 500 * MB // Supabase 무료 요금제
const FILE_LIMIT = 1024 * MB

const SUPABASE = '<https://status.supabase.com|Supabase 상태>에 장애 안내가 있는지 보세요. 안내가 있으면 복구를 기다리면 됩니다.'
const ASK = '10분이 지나도 그대로면 이 메시지를 Claude에게 보여 주세요.'

/** started 시작 제목, ended 끝 제목(없으면 끝을 알리지 않는다), effect 손님에게 생기는 일, todo 할 일 */
export const KINDS = {
  site: {
    started: '사이트가 열리지 않아요', ended: '사이트가 다시 열려요',
    effect: '손님이 앱을 열 수 없어요.',
    todo: `<https://www.vercel-status.com|Vercel 상태>에 장애 안내가 있는지 보세요. 방금 앱을 배포했다면 그 배포가 원인일 수 있어요. ${ASK}`,
  },
  data: {
    started: '식당 정보를 불러오지 못하고 있어요', ended: '식당 정보를 다시 불러와요',
    effect: '앱은 열리지만 지도와 목록에 식당이 나오지 않아요.', todo: `${SUPABASE} ${ASK}`,
  },
  login: {
    started: '로그인 서버가 응답하지 않아요', ended: '로그인이 다시 돼요',
    effect: '새로 로그인할 수 없어요. 로그인 없이 식당을 보는 것은 돼요.', todo: `${SUPABASE} ${ASK}`,
  },
  chat: {
    started: 'AI 채팅이 응답하지 않아요', ended: 'AI 채팅이 다시 응답해요',
    effect: 'AI 채팅만 쓸 수 없어요. 식당 찾기는 돼요.',
    todo: `${SUPABASE} 오래가면 <${SITE}/admin/notices|공지 · 기능>에서 AI 채팅을 잠시 꺼 두세요.`,
  },
  chat_failed: {
    started: 'AI 채팅이 자주 답하지 못하고 있어요', ended: 'AI 채팅이 다시 잘 답해요',
    effect: '채팅 질문의 절반 넘게 답을 받지 못했어요.',
    todo: `<https://www.cloudflarestatus.com|Cloudflare 상태>에 장애 안내가 있는지 보세요. 오래가면 <${SITE}/admin/notices|공지 · 기능>에서 AI 채팅을 잠시 꺼 두세요.`,
  },
  errors: {
    started: '앱 오류가 갑자기 늘었어요', ended: '앱 오류가 줄었어요',
    effect: '일부 손님의 화면이 멈추거나 제대로 나오지 않을 수 있어요.',
    todo: '모니터링 화면의 앱 오류 목록을 찍어 Claude에게 보여 주세요. 방금 앱을 배포했다면 그 배포가 원인일 수 있어요.',
  },
  chat_limit: {
    started: '오늘 AI 채팅 한도의 80%를 썼어요', ended: '',
    effect: '한도를 다 쓰면 오전 9시까지 AI 채팅이 답하지 않아요.', todo: '지금은 할 일이 없어요. 자주 오면 한도를 늘리는 것을 생각해 보세요.',
  },
  storage: {
    started: '저장 공간의 80%를 썼어요', ended: '',
    effect: '아직 문제는 없어요. 가득 차면 가입이나 사진 올리기가 안 될 수 있어요.', todo: '급하지 않아요. 이 메시지를 Claude에게 보여 주고 정리할 것을 찾아 달라고 하세요.',
  },
}
/** 보안 자동 점검이 찾은 것 (supabase/sql/security_watch.sql). 제목은 toolNames.js의 SECURITY_KINDS와 같아야 한다 (daily.test.js가 견준다). ring이면 휴대폰을 울린다 */
export const SECURITY = {
  enter: { title: '처음 보는 곳에서 관리자 화면에 들어왔어요', ring: true },
  admin: { title: '관리자 계정이 새로 생겼어요', ring: true },
  factor: { title: '인증 기기가 새로 등록됐어요', gone: '인증 기기가 지워졌어요', ring: true },
  open_table: { title: '보호 장치가 없는 DB 표가 생겼어요', ring: true },
  open_bucket: { title: '누구나 볼 수 있는 파일 보관함이 생겼어요', ring: true },
  guard: { title: 'DB를 지키는 장치가 바뀌었어요', gone: 'DB를 지키는 장치가 꺼졌어요', ring: true },
  core: { title: '관리자인지 확인하는 방법이 바뀌었어요', ring: true },
  anon_table: { title: '로그인하지 않아도 쓸 수 있는 자료가 늘었어요' },
  anon_function: { title: '로그인하지 않아도 쓸 수 있는 기능이 늘었어요' },
  member_table: { title: '회원이 쓸 수 있는 자료가 늘었어요' },
  member_function: { title: '회원이 쓸 수 있는 기능이 늘었어요' },
  policy: { title: '자료를 볼 수 있는 규칙이 바뀌었어요' },
}
const URGENT = ['site', 'data', 'login', 'errors'] // 지금 움직여야 하는 문제
/** 휴대폰을 울릴 알림인가. 나머지는 소리 없이 글만 남긴다 */
export const isUrgent = (kind, state) => state === 'started' && URGENT.includes(kind)
const TARGETS = { site: '사이트', data: '식당 정보', login: '로그인', chat: 'AI 채팅' }
const SCREENS = { home: '홈', detail: '가게 상세', login: '로그인', signup: '가입', mypage: '마이페이지', owner: '사장님', admin: '관리자', etc: '기타' }

const time = (at) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(at))
export const count = (n) => Number(n).toLocaleString('ko-KR')
const percent = (used, limit) => Math.round((used / limit) * 100)
const seconds = (ms) => `${(ms / 1000).toFixed(1)}초`
export function lasted(from, to) {
  const minutes = Math.max(1, Math.round((new Date(to) - new Date(from)) / 60_000))
  return minutes < 60 ? `${minutes}분` : `${Math.floor(minutes / 60)}시간${minutes % 60 ? ` ${minutes % 60}분` : ''}`
}
const lines = (rows) => rows.filter(([, text]) => text).map(([name, text]) => `• *${name}*: ${text}`).join('\n')
const link = `<${SITE}/admin/status|모니터링 화면 열기>`

const chatUse = (s) => s?.chat_limit ? `${count(s.chat_limit)}개 가운데 ${count(s.chat_used)}개 (${percent(s.chat_used, s.chat_limit)}%)` : ''
const storageUse = (s) => s ? `DB ${percent(s.db_bytes, DB_LIMIT)}%, 올린 파일 ${percent(s.file_bytes, FILE_LIMIT)}%` : ''

/** 숫자로 보여 줄 근거. check는 방금 한 점검 {ok, ms, status}, 답을 못 받았으면 status가 0이다 */
function evidence(kind, { check, sample, problems = [] }) {
  if (TARGETS[kind]) {
    const why = !check || check.ok ? '' : check.status === 0 ? `, ${seconds(check.ms)} 동안 답이 없음` : check.status >= 400 ? `, 서버가 오류로 답함(코드 ${check.status})` : ', 답은 왔지만 내용이 비어 있음'
    return `5분 간격 점검에서 두 번 이어 실패${why}`
  }
  if (kind === 'chat_failed') return sample ? `오늘 질문 ${count(sample.chat_used)}개 가운데 ${count(sample.chat_failed)}개가 실패` : ''
  if (kind === 'chat_limit') return chatUse(sample)
  if (kind === 'storage') return storageUse(sample)
  const total = problems.reduce((sum, p) => sum + p.uses, 0)
  if (!total) return ''
  const byScreen = {}
  for (const p of problems) byScreen[p.screen] = (byScreen[p.screen] ?? 0) + p.uses
  const top = Object.entries(byScreen).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([screen, uses]) => `${SCREENS[screen] ?? '기타'} ${count(uses)}번`)
  return `최근 1~2시간에 ${count(total)}번 (${top.join(', ')})`
}

/** 알릴 것이 없으면 null */
export function alertText(kind, state, facts = {}) {
  const k = KINDS[kind]
  const { incident } = facts
  if (!k?.[state]) return null
  if (state === 'ended') {
    return `✅ *[해결] ${k.ended}*\n${lines([
      ['이어진 시간', incident?.ended_at && `${lasted(incident.started_at, incident.ended_at)} (${time(incident.started_at)} ~ ${time(incident.ended_at)})`],
      ['할 일', '없어요. 저절로 돌아왔어요.'],
    ])}\n${link}`
  }
  return `${isUrgent(kind, state) ? '🔴 *[지금]' : '🟡 *[확인]'} ${k.started}*\n${lines([
    ['알아챈 때', incident && time(incident.started_at)],
    ['근거', evidence(kind, facts)],
    ['손님에게', k.effect],
    ['할 일', k.todo],
  ])}\n${link}`
}

/** 새로 찾은 보안 변화를 한 글로 묶는다. items: security_sweep()의 답. 없으면 null */
export function securityText(items) {
  const groups = new Map()
  for (const { kind, name, state, at } of items) {
    const k = SECURITY[kind] ?? { title: `보안 설정이 바뀌었어요 (${kind})` }
    const title = (state === 'gone' && k.gone) || k.title
    const group = groups.get(title) ?? { ring: !!k.ring, names: [], at }
    group.names.push(name)
    groups.set(title, group)
  }
  if (!groups.size) return null
  const rows = [...groups].sort(([, a], [, b]) => b.ring - a.ring)
  const ring = rows[0][1].ring
  const some = (names) => names.slice(0, 5).join(', ') + (names.length > 5 ? ` 외 ${count(names.length - 5)}개` : '')
  // 이름은 사람이 적은 것도 있어 슬랙이 명령으로 읽는 글자를 바꾼다
  const safe = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const title = rows.length > 1 ? `${rows[0][0]} (그 밖에 ${count(rows.length - 1)}가지)` : rows[0][0]
  return {
    title, ring,
    text: `${ring ? '🔴 *[지금]' : '🟡 *[확인]'} ${title}*\n${lines([
      ['알아챈 때', time(rows[0][1].at)],
      ...rows.map(([name, group]) => [name, safe(some(group.names))]),
      ['아는 일이면', `<${SITE}/admin/security|보안 화면>에서 "아는 일이에요"를 누르세요. 방금 Claude와 DB를 고쳤다면 그 일일 수 있어요.`],
      ['모르는 일이면', '보안 화면에서 "다른 기기 모두 로그아웃"을 누르고, 로그인에 쓰는 구글이나 카카오 비밀번호를 바꾼 뒤, 이 메시지를 Claude에게 보여 주세요.'],
    ])}`,
  }
}

/** 시험 알림. 지금 상태를 실제 값으로 보여 주고, 문제가 생기면 어떻게 오는지 예시를 붙인다 */
export function testText({ checks = [], sample, open = [] }, now = new Date()) {
  const latest = Object.entries(TARGETS).map(([target, name]) => {
    const c = checks.find((x) => x.target === target)
    return c && `${name} ${c.ok ? `정상(${seconds(c.ms)})` : '실패'}`
  }).filter(Boolean)
  const example = alertText('data', 'started', { incident: { started_at: now }, check: { ok: false, ms: 300, status: 503 } })
  return `🔔 *[시험] 슬랙 알림이 잘 연결됐어요*\n${lines([
    ['지금 상태', open.length ? open.map((i) => KINDS[i.kind]?.started).filter(Boolean).join(', ') : '진행 중인 문제가 없어요'],
    ['마지막 점검', checks.length && `${time(checks[0].at)}: ${latest.join(', ')}`],
    ['오늘 AI 채팅', chatUse(sample)],
    ['저장 공간', storageUse(sample)],
  ])}\n${link}\n\n문제가 생기면 이렇게 와요. *아래는 예시이고 실제 문제가 아니에요.*\n${example.split('\n').map((line) => `> ${line}`).join('\n')}`
}

const last = (admin, table, by) => admin.from(table).select('*').order(by, { ascending: false })
/** 문제 하나를 설명할 값. 읽지 못한 값은 비워 두고 알림은 그대로 보낸다 */
export async function readFacts(admin, kind) {
  const [incident, sample, problems] = await Promise.all([
    last(admin, 'monitor_incidents', 'started_at').eq('kind', kind).limit(1).maybeSingle(),
    last(admin, 'monitor_samples', 'at').limit(1).maybeSingle(),
    kind === 'errors'
      ? admin.from('app_problems').select('screen, uses').gte('hour', new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000 - 3_600_000).toISOString())
      : { data: [] },
  ])
  return { incident: incident.data, sample: sample.data, problems: problems.data ?? [] }
}
export async function readStatus(admin) {
  const [checks, sample, open] = await Promise.all([
    last(admin, 'monitor_checks', 'at').limit(4),
    last(admin, 'monitor_samples', 'at').limit(1).maybeSingle(),
    admin.from('monitor_incidents').select('kind').is('ended_at', null),
  ])
  return { checks: checks.data ?? [], sample: sample.data, open: open.data ?? [] }
}
