// 적혀 있는 영업시간과 쉬는 날로 지금 영업 중인지 따진다.
// 틀리게 '영업 중'이라고 하면 헛걸음이 되므로, 조금이라도 모르는 말이 있으면 아무것도 말하지 않는다.
import { hourLines } from './facts.js'

const DAYS = '일월화수목금토'
const RANGE = /(\d{1,2}):(\d{2})\s*[~-]\s*(\d{1,2}):(\d{2})/
const WHEN = '평일|주말|매일|[월화수목금토일](?:요일)?(?:\\s?[~,]\\s?[월화수목금토일](?:요일)?)*'
const LINE = new RegExp(`^(${WHEN})?\\s*(영업시간|준비\\s?시간|브레이크\\s?타임)?\\s*:?\\s*${RANGE.source}$`)
const BREAK = new RegExp(`(?:준비\\s?시간|브레이크\\s?타임)\\s*:?\\s*${RANGE.source}`, 'g')

/** 적힌 날에 그 요일이 들어 있는지. '화~일'은 주를 넘어 잇는다 */
function covers(when, day) {
  if (!when || when === '매일') return true
  if (when === '평일' || when === '주말') return (day === 0 || day === 6) === (when === '주말')
  return when.replace(/요일|\s/g, '').split(',').some((part) => {
    const [from, to = from] = part.split('~').map((name) => DAYS.indexOf(name))
    return (day - from + 7) % 7 <= (to - from + 7) % 7
  })
}

const minutes = (h, m) => Number(h) * 60 + Number(m)
const clock = (n) => `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`

/** 그날 쉬는지. true, false, 알 수 없으면 null */
function closedOn(text, day) {
  if (!text || text === 'none') return false
  if (/^\d+$/.test(text)) return text.includes(String(day))
  const rest = text.replace(/연중\s?무휴|설날|추석|명절|신정|구정|설|당일|연휴|휴무/g, ' ').replace(/[,·/&\s]+/g, ' ').trim()
  if (!rest) return false
  const days = rest.match(/^(?:매주 )?((?:[일월화수목금토](?:요일)? ?)+)$/)?.[1]
  return days ? days.replace(/요일/g, '').includes(DAYS[day]) : null
}

/** 그날의 여는 시간과 준비시간. 읽을 수 없으면 null */
function hoursOn(text, day) {
  const open = []
  const breaks = []
  const add = (list, [h1, m1, h2, m2]) => {
    const from = minutes(h1, m1)
    const to = minutes(h2, m2)
    list.push({ from, to: to > from ? to : to + 1440 })
  }
  for (const line of hourLines(text).flatMap((all) => all.split(/\s\/\s/))) {
    // '(브레이크타임 15:00~17:00, 라스트오더 20:00)'에서 준비시간만 꺼내고 괄호는 지운다
    const noted = [...line.matchAll(/\(([^)]*)\)/g)].map((m) => m[1])
    if (noted.some((note) => !/마지막 주문|라스트\s?오더|준비\s?시간|브레이크|재료/.test(note))) return null
    const bare = line.replace(/\([^)]*\)/g, '').trim()
    if (/^(마지막 주문|라스트\s?오더)/.test(bare)) continue
    const found = bare.match(LINE)
    if (!found) return null
    const [, when, kind, ...range] = found
    if (!covers(when, day)) continue
    if (kind && kind !== '영업시간') add(breaks, range)
    else {
      add(open, range)
      for (const note of noted) for (const [, ...rest] of note.matchAll(BREAK)) add(breaks, rest)
    }
  }
  return open.length === 1 ? { ...open[0], breaks } : null
}

/** 한국 시각의 요일(일요일이 0)과 0시부터 지난 분 */
export function kstClock(date = new Date()) {
  const kst = new Date(date.getTime() + 9 * 3_600_000)
  return { day: kst.getUTCDay(), at: minutes(kst.getUTCHours(), kst.getUTCMinutes()) }
}

/**
 * @returns {{ state: 'open', until: string | null } | { state: 'break', until: string } | { state: 'closed' } | null}
 */
export function openNow(hours, closed, { day, at } = kstClock()) {
  if (!hours) return null
  // 자정을 넘겨 여는 가게는 새벽에는 어제 연 것이다
  const yesterday = (day + 6) % 7
  const late = hoursOn(hours, yesterday)
  const tail = late && late.to > 1440 && at + 1440 < late.to && closedOn(closed, yesterday) === false
  const today = tail ? late : hoursOn(hours, day)
  if (!today) return null
  if (!tail) {
    const off = closedOn(closed, day)
    if (off === null) return null
    if (off) return { state: 'closed' }
  }
  const now = tail ? at + 1440 : at
  if (now < today.from || now >= today.to) return { state: 'closed' }
  const rest = today.breaks.find(({ from, to }) => now >= from && now < to)
  if (rest) return { state: 'break', until: clock(rest.to) }
  // 하루 종일 여는 곳은 '00:00까지'라고 하지 않는다
  return { state: 'open', until: today.to - today.from >= 1440 ? null : clock(today.to) }
}
