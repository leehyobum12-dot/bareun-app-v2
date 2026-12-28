// 말로 적은 문장을 발주, 재고, 근무, 매출, 지출로 나눈다. 휴대폰 안에서 규칙으로만 읽고 밖으로 보내지 않는다.
// 알아듣지 못한 말은 버리지 않고 other로 돌려준다. 저장 전에 사람이 확인하므로, 애매하면 지어내지 않는 쪽을 고른다.
import { addDays } from '../../../shared/utils/day.js'
import { counter, squash } from './supply.js'

const ONES = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 }
const TENS = { 열: 10, 스물: 20, 서른: 30, 마흔: 40, 쉰: 50 }
const SINO = '[일이삼사오육칠팔구]?[백십](?:[일이삼사오육칠팔구]?십)?[일이삼사오육칠팔구]?'
const NUM = `(?:\\d+(?:\\.\\d+)?|(?:열|스물|서른|마흔|쉰)(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉)?|스무|다섯|여섯|일곱|여덟|아홉|${SINO}|[일이삼사오육칠팔구](?=\\s?(?:킬로|키로|kg))|한|두|세|네)`
const toNum = (s) => {
  if (/^\d/.test(s)) return Number(s)
  if (s === '스무') return 20
  if (s in ONES) return ONES[s]
  const ten = Object.keys(TENS).find((t) => s.startsWith(t))
  if (ten) return TENS[ten] + (ONES[s.slice(ten.length)] ?? 0)
  return moneyValue(s) ?? 0
}
const COUNTERS = '봉지|박스|상자|마리|묶음|자루|포대|포기|킬로|키로|kg|망|봉|통|포|단|판|개|병|근|팩|캔|말|관|장|모|손|두름|접'

const DIGIT = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 }
const SMALL = { 십: 10, 백: 100, 천: 1000 }
/** '3만 5천', '만오천', '32만', '30,000', '삼만'을 숫자로. 돈이 아니면 null */
export function moneyValue(text) {
  const s = text.replace(/[\s,원]/g, '')
  let total = 0
  let part = 0
  let num = 0
  let low = Infinity // 이번 묶음에서 마지막에 나온 십·백·천
  for (const token of s.match(/\d+(?:\.\d+)?|./g) ?? []) {
    if (/^\d/.test(token)) num = Number(token)
    else if (token in DIGIT) num = DIGIT[token]
    else if (token in SMALL) {
      // '이백칠십 이백칠십만'처럼 다시 말하면 앞의 것은 버린다. 더하면 큰 값이 지어진다
      if (SMALL[token] >= low) part = 0
      low = SMALL[token]; part += (num || 1) * SMALL[token]; num = 0
    }
    else if (token === '만' || token === '억') { total += (part + num || 1) * (token === '만' ? 1e4 : 1e8); part = 0; num = 0; low = Infinity }
    else return null
  }
  return Math.round(total + part + num) || null
}

// 돈으로 보는 것: '원'으로 끝나거나, 숫자 뒤에 만·천·억이 붙은 것
const UNIT_WORD = '[\\d일이삼사오육칠팔구십백천만억]'
const HANGUL_MAN = '(?<![가-힣])[일이삼사오육칠팔구십백천]+\\s?만(?:\\s?[일이삼사오육칠팔구]?[천백십])*(?![가-힣]*[시개병])'
const MONEY = `(?:${UNIT_WORD}[\\d,.일이삼사오육칠팔구십백천만억 ]*?원|\\d[\\d,.]*(?:\\s?[십백천만억])+(?:\\s?\\d*[십백천])*|\\d{1,3}(?:,\\d{3})+|${HANGUL_MAN})`

const SALE_WORDS = [['card', '카드'], ['cash', '현금'], ['delivery', '배달(?:\\s?앱|의\\s?민족)?|배민|쿠팡\\s?이츠|요기요'], ['other_sales', '기타(?:\\s?매출)?|계좌(?:\\s?이체)?|상품권|쿠폰|매출']]
const COST_WORDS = [
  ['rent', '월세|임대료|가게세'], ['utility', '전기\\s?(?:세|요금)|수도\\s?(?:세|요금)|가스\\s?(?:비|요금)|공과금|관리비|통신비|인터넷\\s?요금'],
  ['fee', '수수료'], ['ads', '광고비|홍보비|광고|전단'], ['labor', '인건비|일당|알바비|주급|월급'],
  ['other', '수리비|소모품|세탁비|청소비|보험료|주차비|기름값|밥값|식대'],
]

// 고쳐 말한 것: '십만 원, 아니 십오만 원', '세 병 아 네 병', '열 시 아니 아홉 시'
const MARK = '(?<![가-힣])(?:아\\s)?(?:아니(?:다|여|고|라|라요)?|맞다|말고)(?![가-힣])'
const unitWordOf = (word) => ({ 봉지: '봉', 킬로: 'kg', 키로: 'kg', 상자: '박스' }[word] ?? word)
const TOKENS = [
  ['money', MONEY],
  ['qty', `(?<![가-힣\\d])${NUM}\\s?(?:${COUNTERS})`],
  ['time', `(?:(?:오전|오후|아침|저녁|밤|새벽|낮)\\s?)?(?<![가-힣\\d])(?:\\d{1,2}|열한|열두|열|다섯|여섯|일곱|여덟|아홉|한|두|세|셋|네|넷)\\s?시(?!간)(?:\\s?\\d{1,2}\\s?분|\\s?반)?`],
]
const tokensIn = (text) => TOKENS.flatMap(([type, source]) => [...text.matchAll(new RegExp(source, 'g'))].map((m) => ({
  type, start: m.index, end: m.index + m[0].length, raw: m[0],
  unit: type === 'qty' ? unitWordOf(m[0].replace(new RegExp(`^${NUM}\\s?`), '')) : '',
  tail: text.slice(m.index + m[0].length).match(/^\s?(부터|까지)/)?.[1] ?? '',
}))).sort((a, b) => a.start - b.start)

/** 앞에 말한 값을 뒤에 고쳐 말한 값으로 바꾼다. 같은 갈래(돈, 수량, 시각)끼리만 바꾼다 */
function correct(text) {
  let out = text
  // '팔만오천이 아니고'처럼 '원'을 빼고 한 번 더 말한 것
  for (let turn = 0; turn < 6; turn += 1) {
    const tokens = tokensIn(out)
    let change = null
    const marks = [...out.matchAll(new RegExp(`${MARK}|(?<![가-힣])아(?=\\s)`, 'g'))]
    for (const mark of marks) {
      const after = mark.index + mark[0].length
      const next = tokens.find((t) => t.start >= after && t.start - after <= (mark[0] === '아' ? 2 : 14))
      if (!next || /^\s?(?:더|씩\s?더)(?![가-힣])/.test(out.slice(next.end))) continue
      const before = tokens.filter((t) => t.type === next.type && t.end <= mark.index && mark.index - t.end <= 45 && (next.type !== 'qty' || t.unit === next.unit))
      const prev = before.findLast((t) => next.tail && t.tail === next.tail) ?? before.at(-1)
      if (prev) { change = { prev, next, mark }; break }
    }
    if (!change) break
    const { prev, next, mark } = change
    out = out.slice(0, prev.start) + next.raw + out.slice(prev.end, mark.index).replace(/[.,\s]+$/, ' ') + out.slice(next.end)
  }
  // 바꿀 값이 없던 '아니', '아'는 품목 이름으로 읽히지 않게 뺀다
  return out.replace(new RegExp(`(?<![가-힣])아\\s(?=아니|맞다)|${MARK}|(?<![가-힣])아(?=[\\s,])`, 'g'), '').replace(/ {2,}/g, ' ')
}

// '개당', '근당', '한 망에', '하나에': 뒤의 돈은 하나 값이다
const PER = `(?:(?<![가-힣])(?:개|근|모|단|봉지|봉|팩|병|통|판|마리|박스|상자|포|망|자루|킬로)당|(?<![가-힣])(?:한|1)\\s?(?:${COUNTERS})(?:에|당)|하나에)`
/** 음성 입력이 자주 틀리게 적는 모양을 바로잡는다. 그대로 두면 금액과 시간이 틀리게 읽힌다 */
const tidy = (text) => text
  .replace(/…|\.{2,}|—/g, ' ')
  .replace(/자정/g, '밤 12시')
  .replace(/(?<![가-힣])[일이삼사오육칠팔구십백]*\s?몇\s?(?:십|백|천)?\s?만\s?원?/g, '') // '육십 몇만 원'은 값이 아니다
  .replace(/수수료\s?(?:떼기|빼기)\s?전/g, '')
  .replace(/([가-힣]당)\s?([일이삼사오육칠팔구십백천]*[백천][일이삼사오육칠팔구십백천]*)(?![가-힣])/g, '$1 $2원') // '팩당 칠천오백'
  .replace(new RegExp(`(?<![가-힣])(?:한|1)\\s?(?:${COUNTERS})씩\\s(?=(?:${NUM})\\s?(?:${COUNTERS}))`, 'g'), '') // '한 박스씩 두 박스'
  // '한 다섯 봉지', '한 십만 원'의 '한'은 '쯤'이라는 뜻이다
  .replace(new RegExp(`(^|\\s)(?:한|약|대략|대충)\\s(?=(?:${NUM})\\s?(?:${COUNTERS})|${MONEY})`, 'g'), '$1')
  // '한 판에 5천 원씩 세 판', '7천 원짜리 두 판'은 '세 판 개당 5천 원'과 같은 말이다
  .replace(new RegExp(`(?:${PER}\\s?(${MONEY})(?:\\s?씩)?|(${MONEY})\\s?(?:씩|짜리))\\s((?:${NUM})\\s?(?:${COUNTERS}))`, 'g'), (all, a, b, count) => `${count} 개당 ${a ?? b}`)
  // '현금 말고 기타로', '카드 아니고 계좌로': 아니라고 한 갈래는 뺀다
  .replace(/(?:카드|현금|배달)(?:은|는)?\s?(?:말고|아니고|아니라)(?=\s(?:계좌|기타|현금|카드|배달))/g, '')
  .replace(/만(?:\s?만)+/g, '만')                 // '120 만만원'
  .replace(/열\s?([12])(?=\s?시)/g, '1$1')         // '열1시'
  .replace(/남\s+았/g, '남았')
  .replace(/현금금/g, '현금')
  .replace(/(^|\s)(?:이제|지금|아직|겨우|벌써|거의|딱)(?=\s)/g, '$1') // '양파는 이제 한 망'의 '이제'는 품목이 아니다
  .replace(/ {2,}/g, ' ')

/** 문장을 일 하나씩으로 자른다. 숫자 안의 쉼표와 점은 두고, '냉장고 문'의 '고'처럼 낱말 끝은 자르지 않는다 */
export const clauses = (text) => text
  .replace(/(샀고|냈고|했고|였고|었고|았고|왔고|갔고|남았고|이고|썼고|쳤고)(?=\s)/g, '$1\n')
  .replace(/(샀어|샀지|샀음|샀다|샀어요|들어왔어|나갔어)(?=\s(?!어제|오늘))/g, '$1\n')
  .split(/\n|[!?]|\.(?!\d)|,(?!\d)|(?:^|\s)(?:그리고|그리고 나서|또|근데)(?=\s)/)
  .map((s) => s.trim()).filter(Boolean)

const clock = (hour, minute, word, near) => {
  let h = Number(toNum(hour))
  const m = minute === '반' ? 30 : Number(minute ?? 0)
  if (!(h >= 0 && h <= 24) || !(m >= 0 && m < 60)) return null
  if (/밤/.test(word ?? '') && h === 12) h = 0
  else if (/오후|저녁|밤/.test(word ?? '')) h = h < 12 ? h + 12 : h
  else if (/오전|아침|새벽/.test(word ?? '')) h %= 12
  else if (h === 12 && near >= 18) h = 0 // 늦게 끝나는 사람의 '열두 시'는 밤이다
  else if (h >= 1 && h <= 11 && near != null && Math.abs(h + 12 - near) < Math.abs(h - near)) h += 12
  return `${String(h % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
const hourOf = (time) => (time ? Number(time.slice(0, 2)) : null)
const TIME = `(오전|오후|아침|저녁|밤|새벽|낮)?\\s?(\\d{1,2}|(?<![가-힣])(?:열한|열두|열|다섯|여섯|일곱|여덟|아홉|한|두|세|셋|네|넷))\\s?시(?!간)(?:\\s?(\\d{1,2})\\s?분|\\s?(반))?`

const CAME = /출근|나왔|왔|시작|나와|나오|와(?:서|라)?(?![가-힣])|온(?:다|대)/
const LEFT = /퇴근|조퇴|갔|끝|마감|에\s?가(?![가-힣])/
/** 시각 바로 뒤의 말로 시작인지 끝인지 안다 */
const sideOf = (after) => {
  if (/^\s?부터/.test(after)) return 'start'
  if (/^\s?까지/.test(after)) return 'end'
  if (/^(?:\s?반)?\s?에서/.test(after)) return 'start'
  const word = after.match(/^\s?(?:에|쯤)?(?:\s?(?:일찍|늦게))?\s?([가-힣]{0,4})/)?.[1] ?? ''
  if (/^(?:출근|나왔|왔|시작|나와|나오|와|온)/.test(word)) return 'start'
  if (/^(?:퇴근|조퇴|갔|끝|마감|나갔|가(?![가-힣]))/.test(word)) return 'end'
  return null
}

function shiftOf(clause, person) {
  const times = [...clause.matchAll(new RegExp(TIME, 'g'))]
  const late = clause.match(new RegExp(`(${NUM})\\s?(시간|분)(?:\\s?(반))?\\s?(?:정도\\s?)?(?:늦|지각)`))
  const came = CAME.test(clause)
  const left = LEFT.test(clause) || /나갔/.test(clause)
  const worked = /일했|근무|연장/.test(clause)
  let start = null
  let end = null
  const read = (t, near) => clock(t[2], t[3] ?? t[4], t[1], near)
  const hour = (t) => Number(toNum(t[2]))
  const asStart = (t) => read(t, hourOf(person.start) ?? (hour(t) < 7 ? 15 : 9))
  const asEnd = (t) => read(t, hourOf(person.end) ?? 19)
  const sided = times.map((t) => [t, sideOf(clause.slice(t.index + t[0].length))])
  if (sided.some(([, side]) => side)) {
    const from = sided.findLast(([, side]) => side === 'start')?.[0]
    const to = sided.findLast(([, side]) => side === 'end')?.[0]
    if (from) start = asStart(from)
    if (to) end = asEnd(to)
    // '여섯 시부터 열한 시'처럼 뒤 시각에 말이 안 붙은 때
    const rest = sided.filter(([t, side]) => !side && t !== from && t !== to)
    if (!end && from && rest.length) end = asEnd(rest.at(-1)[0])
  } else if (times.length >= 2) {
    start = asStart(times[0])
    end = asEnd(times[1])
  } else if (times.length === 1) {
    if (left && !came) end = asEnd(times[0])
    else if (came || worked) start = asStart(times[0])
    else return null
  } else if (late && person.start) {
    const minutes = late[2] === '분' ? toNum(late[1]) : toNum(late[1]) * 60 + (late[3] ? 30 : 0)
    const [h, m] = person.start.split(':').map(Number)
    const at = (h * 60 + m + minutes) % 1440
    start = `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
  } else if (!(came || worked) || /안\s?(나왔|왔)|못\s?(나왔|왔)|쉬|몇\s?시/.test(clause)) return null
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

// 품목 이름 자리에 올 수 없는 말
const NOT_ITEM = /^(?:거|것|게|그거|이거|저거|원|원씩|짜리|씩|아|아니|아니다|어|열|한|개|총|모두|합쳐|반|남은|남았어|남았네|샀어|샀는데|샀고|샀지|글쎄|그래서|쯤|원쯤|원짜리|정도|떨어졌어|남았지|남았나|중|중에|있어|있다|다|더|좀|조금|오늘|어제|내일|손님|사람|직원)$/

function stockOf(clause, known) {
  const gone = /떨어졌|다 ?썼|없어|없음|없네|바닥|도\s?안\s?남|도\s?없/.test(clause)
  if (!gone && !/남았|남아|남음|남은|재고|남네|남어/.test(clause)) return []
  const text = clause.replace(/\s?남은\s?(?:거|것|게|건)(?:은|는)?/g, '')
  const found = [...text.matchAll(new RegExp(`${ITEM_WORD}\\s?(${NUM}|반)\\s?(${COUNTERS})(\\s?반)?(\\s?도\\s?(?:안\\s?남|없))?`, 'g'))]
  const rows = found.filter((m) => !NOT_ITEM.test(m[1])).map((m) => ({
    name: fullName(text.slice(0, m.index), m[1], known), word: unitWordOf(m[3]),
    qty: m[5] ? 0 : m[2] === '반' ? 0.5 : toNum(m[2]) + (m[4] ? 0.5 : 0),
  }))
  if (!rows.length && gone) {
    const item = known.find((k) => squash(text).includes(squash(k.name)))
    const word = text.match(/([가-힣A-Za-z]{2,}?)(?:은|는|이|가|도)?\s?(?:(?:이제|아직)\s)?(?:다\s?)?(?:떨어졌|바닥|하나도\s?없|한\s?개도\s?없)/)?.[1]
    if (item) rows.push({ name: item.name, word: counter(item.unit), qty: 0 })
    else if (word && !NOT_ITEM.test(word)) rows.push({ name: word, word: '개', qty: 0 })
  }
  return rows.map(({ name, word, qty }) => {
    const item = knownItem(name, word, known) ?? knownItem(name, '', known)
    return { type: 'stock', name: item?.name ?? name, unit: item?.unit ?? word, qty, low: item?.low ?? 1, fresh: !item }
  })
}

const isEach = (clause, money) => {
  const at = clause.indexOf(money)
  return new RegExp(`(?:${PER}|씩)[^\\d]{0,6}$`).test(clause.slice(0, at)) || /^\s?(?:씩|짜리)/.test(clause.slice(at + money.length))
}

function buysOf(clause, known) {
  const pattern = new RegExp(`${ITEM_WORD}\\s?(${NUM}|하나)\\s?(${COUNTERS}|(?<=하나))(?![가-힣]*당)(?:을|를|에)?(?:\\s?(${PER})?\\s?(${MONEY})(\\s?씩)?)?`, 'g')
  const bought = /샀|사 ?왔|들어|시켰|주문|받았|입고|구입|원/.test(clause)
  return [...clause.matchAll(pattern)].flatMap((m) => {
    const money = m[5] ? moneyValue(m[5]) : null
    if (!money && !bought) return []
    const qty = toNum(m[2])
    if (!qty || NOT_ITEM.test(m[1])) return []
    const word = m[3] ? unitWordOf(m[3]) : '개'
    const name = fullName(clause.slice(0, m.index), m[1], known)
    const item = knownItem(name, word, known)
    const each = money && (m[4] || m[6] || isEach(clause, m[5]))
    return [{ type: 'buy', name: item?.name ?? name, unit: item?.unit ?? word, qty, total: money ? (each ? Math.round(money * qty) : money) : null, place: '' }]
  })
}

/** 산 것을 말한 다음에 값만 말한 때: '개당 7천 원씩', '총 48만 원 드렸어' */
function priceOf(clause, items) {
  let paid = clause.match(new RegExp(MONEY, 'g'))
  // '근당 12만 원이니까 36만 원'은 하나 값을 쓴다
  if (paid?.length > 1) paid = paid.filter((m) => isEach(clause, m)).slice(0, 1)
  if (paid?.length !== 1 || !/총|모두|합|당|씩|짜리|줬|드렸|냈|원/.test(clause)) return false
  const open = items.filter((i) => i.type === 'buy' && i.total == null)
  const item = open.find((i) => squash(clause).includes(squash(i.name))) ?? open.at(-1)
  const money = moneyValue(paid[0])
  if (!item || !money) return false
  item.total = isEach(clause, paid[0]) ? Math.round(money * item.qty) : money
  item.text = `${item.text} ${clause}`
  return true
}

function moneyLines(clause, words, type) {
  const all = words.map(([, w]) => w).join('|')
  const categoryOf = (word) => words.find(([, w]) => new RegExp(`^(?:${w})$`).test(word))?.[0]
  const row = (word, amount) => ({ type, category: categoryOf(word), amount, memo: type === 'cost' ? word.slice(0, 30) : '' })
  // 갈래 말과 돈 사이의 '이번 달', '으로' 같은 말은 건너뛴다. 조사 '이'를 '이십만'에서 떼지 않는다
  const gap = `(?:(?:은|는|이|가|로|으로)(?=\\s|\\d))?(?:\\s?(?!${all})[가-힣]+?){0,4}?\\s?`
  const pattern = new RegExp(`(${all})(?:\\s?(?:매출|결제)(?!${all.replace('|매출', '')}))?${gap}(${MONEY})(?!\\s?씩)`, 'g')
  const rows = [...clause.matchAll(pattern)].flatMap((m) => {
    const amount = moneyValue(m[2])
    return amount ? [row(m[1], amount)] : []
  })
  if (rows.length) return rows
  // 돈을 먼저 말한 때: 갈래와 돈이 하나씩이면 짝을 짓는다
  const named = clause.match(new RegExp(all, 'g'))
  const paid = [...clause.matchAll(new RegExp(`(${MONEY})(?!\\s?씩)`, 'g'))]
  if (named?.length && new Set(named.map(categoryOf)).size === 1 && paid.length === 1 && moneyValue(paid[0][1])) return [row(named[0], moneyValue(paid[0][1]))]
  return []
}

// '고쳐야 해', '내일 ~'처럼 아직 하지 않은 일. '적어야 되나'는 적어 달라는 말이다
const AHEAD = /내일|모레|다음\s?주|(?<!적어)(?<![거이뭐])야\s?(?:해|돼|되|하|허|겠)|(?:해|사|가|챙겨|보내)야지|할 ?것|예정/

/** 나눌 곳이 없는 말. 할 일처럼 들리면(todo) 사장님 '내 일정'에 적을지 먼저 권한다 */
function todoOf(text, body, day, today) {
  const ahead = /모레/.test(body) ? 2 : /내일/.test(body) ? 1 : /다음\s?주/.test(body) ? 7 : 0
  const title = body.replace(/(?:^|\s)(?:내일|모레)(?=\s|$)/g, ' ').trim().slice(0, 40)
  return { text, title, day: ahead ? addDays(today, ahead) : day, todo: ahead > 0 || AHEAD.test(body) || /예약|휴무|까먹/.test(body) }
}

/**
 * staff: 직원(그만둔 사람 제외), known: 아는 품목 [{name, unit, low}], today: '2026-12-28'
 * 돌려주는 것: { items: [{type, day, text, ...}], other: [{text, title, day, todo}] }
 */
export function readSay(text, { staff = [], known = [], today }) {
  const items = []
  const other = []
  let day = today
  let last = null // 바로 앞에서 말한 직원. '열한 시부터 다섯 시까지 했어'처럼 이름 없이 이어 말한다
  const plain = tidy(text)
  // '이만 원 준호 여섯 시 출근'처럼 값 뒤에 바로 직원 이름이 오면 다른 일이다
  const fixed = staff.reduce((t, p) => t.split(`원 ${p.name}`).join(`원\n${p.name}`), correct(plain))
  for (const clause of clauses(fixed)) {
    if (/그저께|그제/.test(clause)) day = addDays(today, -2)
    else if (/어제|어저께/.test(clause)) day = addDays(today, -1)
    else if (/오늘/.test(clause)) day = today
    const body = clause.replace(/(?:^|\s)(?:오늘|어제|어저께|그저께|그제)(?:은|는)?(?=\s|$)/g, ' ').trim()
    // '내일 ~ 사야 해'처럼 아직 하지 않은 일은 적지 않는다
    const ahead = AHEAD.test(body)
    const named = [...staff].sort((a, b) => b.name.length - a.name.length).find((p) => body.includes(p.name))
    const person = named ?? (/(?:부터|까지)/.test(body) && new RegExp(TIME).test(body) ? last : null)
    last = named ?? (body.length < 4 ? last : null)
    let found = []
    if (person && !ahead && !/몇\s?시|문자|연락|전화/.test(body)) {
      const shift = shiftOf(body, person)
      // 같은 사람의 같은 날 시간을 다시 말하면 나중 말로 고친다
      const before = shift && items.findIndex((i) => i.type === 'shift' && i.staff === shift.staff && i.day === day)
      if (shift && before >= 0) items.splice(before, 1)
      if (shift) found = [shift]
    }
    // 직원 이름이 있어도 '민수 알바비 7만 원'은 지출이다
    if (!found.length && !ahead) {
      found = named ? moneyLines(body, COST_WORDS, 'cost') : stockOf(body, known)
      if (!found.length && !named) found = moneyLines(body, COST_WORDS, 'cost')
      if (!found.length && !named && !/샀|주문/.test(body)) found = moneyLines(body, SALE_WORDS, 'sales')
      if (!found.length && !named && !/얼마(?:였더라|였지(?!는)|지|더라|나\s?하)|원(?:쯤)?\s?(?:하나|할까)(?![가-힣])/.test(body)) {
        found = buysOf(body, known)
        // '3만 원에 양파 두 망'처럼 돈을 먼저 말한 때
        const paid = body.match(new RegExp(MONEY, 'g'))
        if (found.length === 1 && found[0].total == null && paid?.length === 1) {
          const money = moneyValue(paid[0])
          found[0].total = money && isEach(body, paid[0]) ? Math.round(money * found[0].qty) : money
        }
      }
      if (!found.length && !named && priceOf(body, items)) continue
    }
    if (found.length) items.push(...found.map((item) => ({ ...item, day: item.type === 'stock' ? today : day, text: clause })))
    else other.push(todoOf(clause, body, day, today))
  }
  // 음성 입력이 같은 말을 두 번 적기도 한다. 재고는 한 품목에 하나만 남긴다
  const seen = new Map(items.filter((i) => i.type === 'stock').map((i) => [`${i.name}|${i.unit}`, i]))
  const corrected = new RegExp(MARK).test(plain)
  // 같은 금액을 두 번 말한 것은 한 번만. '아니 그거 배달이야'로 갈래를 고쳤으면 뒤의 것만
  const paid = (i) => i.type === 'sales' || i.type === 'cost'
  const again = (i, n) => paid(i) && items.slice(n + 1).some((j) => j.type === i.type && j.day === i.day && j.amount === i.amount && (j.category === i.category || corrected))
  return { items: items.filter((i, n) => (i.type !== 'stock' || seen.get(`${i.name}|${i.unit}`) === i) && !again(i, n)), other, corrected }
}
