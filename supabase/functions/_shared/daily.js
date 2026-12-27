// supabase/functions/_shared/daily.js — 매일 아침 슬랙으로 보내는 요약
//
// 값은 DB의 daily_summary가 센다 (supabase/sql/slack_summary.sql, 평소와 다른 것은 data_watch.sql). 횟수만 쓰고 회원 정보나 문의 내용은 넣지 않는다.
import { count, KINDS, lasted, SITE } from './alerts.js'

const DAY = 86_400_000
/** 급한 순서. [이름, 관리자 화면] */
const TODO = {
  security: ['확인할 보안 변화', '/admin/security'],
  rights: ['권리 침해 신고', '/admin/feedback'],
  reviews: ['사장님 서류 심사', '/admin/reviews'],
  inquiries: ['답변을 기다리는 문의', '/admin/feedback'],
  reports: ['식당 정보 신고', '/admin/feedback'],
  local: ['손님 추천 식당 확인', '/admin/local'],
}
const SWITCHES = { chat: 'AI 채팅', owner: '가게 등록 신청', local: '식당 추천 받기', feedback: '신고 · 문의' }
/** src/domains/admin/lib/toolNames.js의 CHORES와 같아야 한다 (daily.test.js가 견준다) */
export const CHORES = { stores: ['식당 정보 채우기', 7], backup: ['백업 확인', 30], admins: ['관리자 계정 확인', 30], access: ['접속기록 점검', 30], policy: ['처리방침 확인', 90] }

const link = (to, name) => `<${SITE}${to}|${name}>`
const dayName = (at) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' }).format(at)

function waiting(since, now) {
  const days = Math.floor((now - Date.parse(since)) / DAY)
  return days >= 1 ? `, ${days}일째 기다림` : ''
}

/** 평소와 다른 것: 오래된 자료, 줄어든 식당 수, 멈춘 자동 작업, 줄어든 손님 */
function watchRows(watch, now) {
  if (!watch) return []
  const { sources, stores, jobs, behaviour } = watch
  const row = (name, detail) => `${link('/admin/status', name)} (${detail})`
  return [
    ...stores.dropped ? [row('앱에 보이는 식당이 갑자기 줄었어요', `${count(stores.before)}곳 → ${count(stores.shown)}곳`)] : [],
    ...jobs.filter((j) => j.state === 'stopped' || j.state === 'failed')
      .map((j) => row(`자동 작업: ${j.name}`, j.note ?? (j.state === 'failed' ? '마지막 실행 실패' : '멈춤'))),
    ...sources.filter((s) => s.late)
      .map((s) => row(`오래된 자료: ${s.name}`, `${Math.floor((now - Date.parse(s.at)) / DAY)}일 전 자료, ${s.help}`)),
    ...behaviour.filter((b) => b.state === 'low')
      .map((b) => row(`어제 ${b.name} 수가 크게 줄었어요`, `평소 ${count(b.usual)}${b.unit} → 어제 ${count(b.yesterday)}${b.unit}`)),
  ]
}

/** 식당 수가 바뀐 만큼. 갑자기 줄어든 것은 처리할 일에 적는다 */
function storeChange(stores) {
  const diff = stores?.before == null || stores.dropped ? 0 : stores.shown - stores.before
  return diff !== 0 && `앱에 보이는 식당 ${count(stores.shown)}곳 (${count(Math.abs(diff))}곳 ${diff > 0 ? '늘어남' : '줄어듦'})`
}

/** 사람이 처리할 일. 하나라도 있으면 요약이 휴대폰을 울린다 */
function todoRows({ todo, incidents, watch }, now) {
  return [
    ...incidents.filter((i) => !i.ended_at && KINDS[i.kind])
      .map((i) => `${link('/admin/status', KINDS[i.kind].started)} (${lasted(i.started_at, now)}째)`),
    ...Object.entries(TODO).filter(([key]) => todo[key]?.n > 0)
      .map(([key, [name, to]]) => `${link(to, name)} ${count(todo[key].n)}건${waiting(todo[key].since, now)}`),
    ...todo.off.map((key) => `${link('/admin/notices', `꺼 둔 기능: ${SWITCHES[key] ?? key}`)} (문제가 풀렸으면 다시 켜세요)`),
    ...watchRows(watch, now),
  ]
}

export function dailyText(data, now = new Date()) {
  const rows = todoRows(data, now)
  const chores = Object.entries(CHORES)
    .filter(([key, [, days]]) => !data.todo.chores[key] || now - Date.parse(data.todo.chores[key]) >= days * DAY)
    .map(([, [name]]) => name)
  const ended = data.incidents.filter((i) => i.ended_at && KINDS[i.kind])
    .map((i) => `${KINDS[i.kind].started} (${lasted(i.started_at, i.ended_at)} 뒤 풀림)`)
  const numbers = [
    data.visitors != null && `이용자 ${count(data.visitors)}명`,
    `새 회원 ${count(data.new_members)}명`,
    `AI 질문 ${count(data.chat?.used ?? 0)}개${data.chat?.failed ? ` (${count(data.chat.failed)}개 실패)` : ''}`,
  ].filter(Boolean)
  const list = (items) => items.map((item) => `• ${item}`).join('\n')
  const text = [
    `☀️ *${dayName(now)} 아침 요약*`,
    rows.length ? `*처리할 일 ${rows.length}가지*\n${list(rows)}` : '*처리할 일이 없어요*',
    `*어제*\n${list([numbers.join(', '), storeChange(data.watch?.stores), ...(ended.length ? ended : data.incidents.length ? [] : ['서비스 문제 없음'])].filter(Boolean))}`,
    chores.length && `*때가 된 정기 점검*\n${list([`${chores.join(', ')} (${link('/admin/todo', '할 일')}에서 하는 법을 볼 수 있어요)`])}`,
  ].filter(Boolean).join('\n\n')
  return { text, ring: rows.length > 0 }
}
