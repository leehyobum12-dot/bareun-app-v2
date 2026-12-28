// 말로 적은 문장을 발주, 재고, 근무, 매출, 지출로 나눈다. 휴대폰 안에서 규칙으로만 읽고 밖으로 보내지 않는다.
// 알아듣지 못한 말은 버리지 않고 other로 돌려준다. 저장 전에 사람이 확인하므로, 애매하면 지어내지 않는 쪽을 고른다.
import { addDays } from '../../../shared/utils/day.js'
import { counter, squash } from './supply.js'

const NATIVE = { 한: 1, 두: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12, 스무: 20 }
const NUM = `(?:\\d+(?:\\.\\d+)?|열한|열두|열|스무|다섯|여섯|일곱|여덟|아홉|한|두|세|네)`
const toNum = (s) => NATIVE[s] ?? Number(s)
const COUNTERS = '봉지|박스|상자|마리|묶음|킬로|kg|망|봉|통|포|단|판|개|병|근|팩|캔|말|자루|관|장|모|손|두름|접'

const DIGIT = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 }
const SMALL = { 십: 10, 백: 100, 천: 1000 }
/** '3만 5천', '만오천', '32만', '30,000', '삼만'을 숫자로. 돈이 아니면 null */
export function moneyValue(text) {
  const s = text.replace(/[\s,원]/g, '')
  let total = 0
  let part = 0
  let num = 0
  for (const token of s.match(/\d+(?:\.\d+)?|./g) ?? []) {
    if (/^\d/.test(token)) num = Number(token)
    else if (token in DIGIT) num = DIGIT[token]
    else if (token in SMALL) { part += (num || 1) * SMALL[token]; num = 0 }
    else if (token === '만' || token === '억') { total += (part + num || 1) * (token === '만' ? 1e4 : 1e8); part = 0; num = 0 }
    else return null
  }
  return Math.round(total + part + num) || null
}

// 돈으로 보는 것: '원'으로 끝나거나, 숫자 뒤에 만·천·억이 붙은 것
const UNIT_WORD = '[\\d일이삼사오육칠팔구십백천만억]'
const MONEY = `(?:${UNIT_WORD}[\\d,.일이삼사오육칠팔구십백천만억 ]*?원|\\d[\\d,.]*(?:\\s?[십백천만억])+(?:\\s?\\d*[십백천])*|\\d{1,3}(?:,\\d{3})+)`

const SALE_WORDS = [['card', '카드'], ['cash', '현금'], ['delivery', '배달(?:\\s?앱|의\\s?민족)?'], ['other_sales', '매출']]
const COST_WORDS = [
  ['rent', '월세|임대료|가게세'], ['utility', '전기\\s?(?:세|요금)|수도\\s?(?:세|요금)|가스\\s?(?:비|요금)|공과금|관리비|통신비|인터넷\\s?요금'],
  ['fee', '수수료'], ['ads', '광고비|홍보비|전단'], ['labor', '인건비|일당|알바비'],
  ['other', '수리비|소모품|세탁비|청소비|보험료|주차비|기름값'],
]

/** 음성 입력이 자주 틀리게 적는 모양을 바로잡는다. 그대로 두면 금액과 시간이 틀리게 읽힌다 */
const tidy = (text) => text
  .replace(/만(?:\s?만)+/g, '만')                 // '120 만만원'
  .replace(/열\s?([12])(?=\s?시)/g, '1$1')         // '열1시'
  .replace(/남\s+았/g, '남았')
  .replace(/현금금/g, '현금')
  .replace(/(^|\s)(?:이제|지금|아직|겨우|벌써|거의|딱)(?=\s)/g, '$1') // '양파는 이제 한 망'의 '이제'는 품목이 아니다
  .replace(/ {2,}/g, ' ')

/** 문장을 일 하나씩으로 자른다. 숫자 안의 쉼표와 점은 두고, '냉장고 문'의 '고'처럼 낱말 끝은 자르지 않는다 */
export const clauses = (text) => text
  .replace(/(샀고|냈고|했고|였고|었고|았고|왔고|갔고|남았고|이고|썼고|쳤고)(?=\s)/g, '$1\n')
  .split(/\n|[!?]|\.(?!\d)|,(?!\d)|(?:^|\s)(?:그리고|그리고 나서|또)(?=\s)/)
  .map((s) => s.trim()).filter(Boolean)

const clock = (hour, minute, word, near) => {
  let h = Number(toNum(hour))
  const m = minute === '반' ? 30 : Number(minute ?? 0)
  if (!(h >= 0 && h <= 24) || !(m >= 0 && m < 60)) return null
  if (/오후|저녁|밤/.test(word ?? '')) h = h < 12 ? h + 12 : h
  else if (/오전|아침|새벽/.test(word ?? '')) h %= 12
  else if (h >= 1 && h <= 11 && near != null && Math.abs(h + 12 - near) < Math.abs(h - near)) h += 12
  return `${String(h % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
const hourOf = (time) => (time ? Number(time.slice(0, 2)) : null)
const TIME = `(오전|오후|아침|저녁|밤|새벽|낮)?\\s?(\\d{1,2}|(?<![가-힣])(?:열한|열두|열|다섯|여섯|일곱|여덟|아홉|한|두|세|셋|네|넷))\\s?시(?!간)(?:\\s?(\\d{1,2})\\s?분|\\s?(반))?`

function shiftOf(clause, person) {
  const times = [...clause.matchAll(new RegExp(TIME, 'g'))]
  const late = clause.match(new RegExp(`(${NUM})\\s?(시간|분)(?:\\s?(반))?\\s?(?:정도\\s?)?(?:늦|지각)`))
  const came = /출근|나왔|왔|시작/.test(clause)
  const left = /퇴근|갔|끝/.test(clause)
  const worked = /일했|근무/.test(clause)
  let start = null
  let end = null
  const read = (t, near) => clock(t[2], t[3] ?? t[4], t[1], near)
  if (times.length >= 2) {
    start = read(times[0], hourOf(person.start) ?? (Number(toNum(times[0][2])) < 7 ? 15 : 9))
    end = read(times[1], hourOf(person.end) ?? 19)
  } else if (times.length === 1) {
    const h = Number(toNum(times[0][2]))
    if (left && !came) end = read(times[0], hourOf(person.end) ?? 19)
    else if (came || worked) start = read(times[0], hourOf(person.start) ?? (h < 7 ? 15 : 9))
    else return null
  } else if (late && person.start) {
    const minutes = late[2] === '분' ? toNum(late[1]) : toNum(late[1]) * 60 + (late[3] ? 30 : 0)
    const [h, m] = person.start.split(':').map(Number)
    const at = (h * 60 + m + minutes) % 1440
    start = `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
  } else if (!(came || worked) || /안\s?(나왔|왔)|못\s?(나왔|왔)|쉬/.test(clause)) return null
  // 시각을 말했는데 못 읽었으면 평소 시간으로 덮지 않고 비워 둔다
  else if (/시(?:에|부터|까지)/.test(clause)) return { type: 'shift', staff: person.id, name: person.name, start: '', end: '', rest: person.rest ?? 0, filled: [] }
  const filled = []
  if (!start && person.start) { start = person.start; filled.push('시작') }
  if (!end && person.end) { end = person.end; filled.push('끝') }
  return { type: 'shift', staff: person.id, name: person.name, start: start ?? '', end: end ?? '', rest: person.rest ?? 0, filled }
}

/** 아는 품목(발주 기록, 재고)에서 이름이 같은 것. 말한 세는 말과 맞는 단위를 먼저 고른다 */
const knownItem = (name, word, known) => {
  const same = known.filter((k) => squash(k.name) === squash(name))
  return same.find((k) => counter(k.unit) === word) ?? (word ? null : same[0]) ?? null
}
const ITEM_WORD = '([가-힣A-Za-z]+?)(?:을|를|은|는|이|가|도)?'
/** 두 낱말 이름('깐 마늘', '대파 흰대')은 아는 품목일 때만 붙여 본다 */
const fullName = (before, name, known) => {
  const prev = before.trim().split(/\s+/).at(-1) ?? ''
  return known.some((k) => squash(k.name) === squash(prev + name)) ? prev + name : name
}
const unitWordOf = (word) => ({ 봉지: '봉', 킬로: 'kg', 상자: '박스' }[word] ?? word)

function stockOf(clause, known) {
  const gone = /떨어졌|다 ?썼|없어|바닥/.test(clause)
  if (!gone && !/남았|남아|남음|남은|재고/.test(clause)) return []
  const found = [...clause.matchAll(new RegExp(`${ITEM_WORD}\\s?(${NUM}|반)\\s?(${COUNTERS})`, 'g'))]
  const rows = found.map((m) => ({ name: fullName(clause.slice(0, m.index), m[1], known), word: unitWordOf(m[3]), qty: m[2] === '반' ? 0.5 : toNum(m[2]) }))
  if (!rows.length && gone) {
    const item = known.find((k) => squash(clause).includes(squash(k.name)))
    if (item) rows.push({ name: item.name, word: counter(item.unit), qty: 0 })
  }
  return rows.map(({ name, word, qty }) => {
    const item = knownItem(name, word, known) ?? knownItem(name, '', known)
    return { type: 'stock', name: item?.name ?? name, unit: item?.unit ?? word, qty, low: item?.low ?? 1 }
  })
}

function buysOf(clause, known) {
  const per = `(?:(?:한|1)\\s?(?:${COUNTERS})에|개당|하나에|씩)`
  const pattern = new RegExp(`${ITEM_WORD}\\s?(${NUM})\\s?(${COUNTERS})(?![가-힣]*당)(?:을|를|에)?(?:\\s?(${per})?\\s?(${MONEY})(\\s?씩)?)?`, 'g')
  const bought = /샀|사 ?왔|들어|시켰|주문|받았|입고|구입|원/.test(clause)
  return [...clause.matchAll(pattern)].flatMap((m) => {
    const money = m[5] ? moneyValue(m[5]) : null
    if (!money && !bought) return []
    const qty = toNum(m[2])
    if (!qty) return []
    const word = unitWordOf(m[3])
    const name = fullName(clause.slice(0, m.index), m[1], known)
    const item = knownItem(name, word, known)
    const each = money && (m[4] || m[6])
    return [{ type: 'buy', name: item?.name ?? name, unit: item?.unit ?? word, qty, total: money ? (each ? Math.round(money * qty) : money) : null, place: '' }]
  })
}

function moneyLines(clause, words, type) {
  const rows = []
  const names = words.map(([, w]) => w).join('|')
  const pattern = new RegExp(`(${names})\\s?(?:매출|결제)?(?:은|는|이|가|로)?\\s?(${MONEY})`, 'g')
  for (const m of clause.matchAll(pattern)) {
    const category = words.find(([, w]) => new RegExp(`^(?:${w})$`).test(m[1]))?.[0]
    const amount = moneyValue(m[2])
    if (category && amount) rows.push({ type, category, amount, memo: type === 'cost' ? m[1].slice(0, 30) : '' })
  }
  return rows
}

/** 나눌 곳이 없는 말. 할 일처럼 들리면(todo) 사장님 '내 일정'에 적을지 먼저 권한다 */
function todoOf(text, body, day, today) {
  const ahead = /모레/.test(body) ? 2 : /내일/.test(body) ? 1 : 0
  const title = body.replace(/(?:^|\s)(?:내일|모레)(?=\s|$)/g, ' ').trim().slice(0, 40)
  return { text, title, day: ahead ? addDays(today, ahead) : day, todo: ahead > 0 || /해야|야 ?해|야 ?돼|할 ?것|예정|예약/.test(body) }
}

/**
 * staff: 직원(그만둔 사람 제외), known: 아는 품목 [{name, unit, low}], today: '2026-12-28'
 * 돌려주는 것: { items: [{type, day, text, ...}], other: [{text, title, day, todo}] }
 */
export function readSay(text, { staff = [], known = [], today }) {
  const items = []
  const other = []
  let day = today
  for (const clause of clauses(tidy(text))) {
    if (/그저께|그제/.test(clause)) day = addDays(today, -2)
    else if (/어제|어저께/.test(clause)) day = addDays(today, -1)
    else if (/오늘/.test(clause)) day = today
    const body = clause.replace(/(?:^|\s)(?:오늘|어제|어저께|그저께|그제)(?:은|는)?(?=\s|$)/g, ' ').trim()
    const person = [...staff].sort((a, b) => b.name.length - a.name.length).find((p) => body.includes(p.name))
    let found = []
    if (person) {
      const shift = shiftOf(body, person)
      if (shift) found = [shift]
    } else {
      // '내일 ~ 사야 해'처럼 아직 하지 않은 일은 적지 않는다
      if (!/내일|모레|해야|야 ?해|야 ?돼|할 ?것|예정/.test(body)) {
        found = stockOf(body, known)
        if (!found.length) found = moneyLines(body, COST_WORDS, 'cost')
        if (!found.length && /매출|카드|현금|배달/.test(body) && !/샀|주문/.test(body)) found = moneyLines(body, SALE_WORDS, 'sales')
        if (!found.length) {
          found = buysOf(body, known)
          // '3만 원에 양파 두 망'처럼 돈을 먼저 말한 때
          const paid = body.match(new RegExp(MONEY, 'g'))
          if (found.length === 1 && found[0].total == null && paid?.length === 1) found[0].total = moneyValue(paid[0])
        }
      }
    }
    if (found.length) items.push(...found.map((item) => ({ ...item, day: item.type === 'stock' ? today : day, text: clause })))
    else other.push(todoOf(clause, body, day, today))
  }
  // 음성 입력이 같은 말을 두 번 적기도 한다. 재고는 한 품목에 하나만 남긴다
  const seen = new Map(items.filter((i) => i.type === 'stock').map((i) => [`${i.name}|${i.unit}`, i]))
  return { items: items.filter((i) => i.type !== 'stock' || seen.get(`${i.name}|${i.unit}`) === i), other }
}
