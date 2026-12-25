// 식당, 메뉴, 동네, 지도 이름을 중국어, 일본어, 베트남어로 바꾸는 틀. 낱말을 나누는 일은 영어(en/names.js)와 같이 한다.
// 뜻이 있는 말(음식, 가게 종류)은 각 언어의 words.js로 옮기고, 고유한 말은 소리 나는 대로 적는다: 순희네흑돼지 Sunhuine 黑猪肉, スンヒネ黒豚, Heo đen Sunhuine
import { BRANDS, FOODS, mapName as inEnglish, memo, NAME_WORDS, pairs, PLACE_WORDS, storeName as englishName, storeWords, toKorean as fromEnglish, words as splitWords } from './en/names.js'
import { capital, romanize } from './en/romanize.js'

/** 화면에서 줄여 쓰는 시·도 이름. 같은 이름의 군(고성군)을 가릴 때 쓴다 */
const PROVINCE = { 강원: '강원특별자치도', 경남: '경상남도' }
const HANGUL = /[가-힣]/
const KATAKANA = /[\u30a0-\u30ff]/ // 가타카나끼리 붙으면 어디서 끊어 읽을지 알 수 없어 띄운다
const CJK = /[\u3040-\u30ff\u3400-\u9fff々（）]/
const BRAND = Object.fromEntries(BRANDS)
const PLACE = new Set(PLACE_WORDS)
export const latin = (ko) => capital(romanize(ko))

/** '애월읍涯月邑,…'으로 묶어 둔 이름을 푼다 */
export const readPlaces = (text) => new Map([...text.matchAll(/([가-힣](?:[가-힣\d ]*[가-힣])?)([^가-힣,\s]+)/g)].map(([, ko, name]) => [ko, name]))

/** 붙여 쓰는 글자(한자, 가나)끼리는 붙이고, 로마자와 만나는 자리만 띄운다 */
const glue = (parts) => parts.filter(Boolean).reduce((line, part) => {
  const [a, b] = [line.at(-1), part[0]]
  const tight = !line || /[(（\s]/.test(a) || /[)）,.!?\s]/.test(b) || (CJK.test(a) && CJK.test(b) && !(KATAKANA.test(a) && KATAKANA.test(b))) || (/\d/.test(a) && CJK.test(b)) || (CJK.test(a) && /\d/.test(b))
  return line + (tight ? '' : ' ') + part
}, '')

/** 메뉴 하나를 적을 때만 붙이는 풀이를 뗀다: ボマル（巻貝） → ボマル */
const short = (text) => text.replace(/（.*?）/g, '')

/**
 * @param {object} dict 그 언어의 words.js
 * @param {object} rules
 *   sound: 고유한 말을 적는 법, place(name, before): 시·군·구·읍·면·동 이름, places(names): 큰 곳부터 온 이름 잇기, road: 길 이름,
 *   phrase: [글자, 뜻을 옮긴 말인지][]을 한 줄로, branch(where, kind, named): 지점 이름(named: 앞에 이름이 따로 있는지), unit(n, 단위): 2층·1호·24시, comma: 메뉴 사이,
 *   plain: 검색어를 견줄 모양, aliases: 검색에서만 알아듣는 말, towns: 검색에서 알아들을 동네 이름
 */
export function makeNames(dict, { sound, place, places, road, phrase, branch, unit, comma, plain, aliases, towns }) {
  const { words, brands, cooked, biz, marks, suffix } = dict
  const COOKED = Object.entries(cooked).sort(([a], [b]) => b.length - a.length)
  const SUFFIX = Object.entries(suffix).sort(([a], [b]) => b.length - a.length)
  const LONGEST = Math.max(...Object.keys(words).map((w) => w.length))

  /** 아는 낱말만으로 나눌 수 있으면 나눈다. shortest보다 짧은 낱말은 쓰지 않는다 */
  function compound(text, shortest = 1) {
    if (!text) return []
    for (let n = Math.min(text.length, LONGEST); n >= shortest; n--) {
      const word = words[text.slice(0, n)]
      const rest = word && compound(text.slice(n), shortest)
      if (rest) return [short(word), ...rest]
    }
    return null
  }
  const known = (list) => list.map((w) => [w, true])
  const line = (list) => phrase(known(list))

  /* ── 식당 이름 ── */

  /** 낱말 하나를 [옮긴 말, 뜻을 옮긴 말인지][]로 */
  const word = memo((ko) => {
    const [, no, counter] = ko.match(/^(\d+)(시간|시|분|호|층|가)$/) ?? []
    if (counter) return [[unit(no, counter), false]]
    if (!HANGUL.test(ko)) return [[ko, false]]
    if (words[ko]) return [[short(words[ko]), true]]
    const stem = words[ko.slice(0, -1)]
    if (stem && /[와과]$/.test(ko)) return [[short(stem), true], ['&', false]] // 한우와 돌솥밥
    if (stem && /[가의]$/.test(ko)) return [[short(stem), true]]
    if (PLACE.has(ko)) {
      const name = place(ko)
      if (name) return [[name, false]]
    }
    const loan = brands[ko] ?? BRAND[ko] ?? NAME_WORDS[ko]
    if (loan) return [[loan, false]]
    const parts = compound(ko, 2)
    return parts ? known(parts) : [[sound(ko), false]]
  })

  const storeName = memo((name) => {
    if (!name) return ''
    if (!HANGUL.test(name)) return name
    if (!HANGUL.test(englishName(name)) && /\(\s*[A-Za-z][^()가-힣]{3,}\)$/.test(name) && name.includes(englishName(name))) return englishName(name) // 랜딩 다이닝(Landing Dining)
    // 이름, 지점 자리, 지점 뒤에 붙은 말(층)로 나눈다. 지점 앞에 이름이 없으면 그 자리가 이름이다: 쇠소깍횟집본점
    const parts = storeWords(name)
    const at = parts.findIndex(([, , kind]) => kind)
    const end = parts.findIndex(([, , kind]) => kind === 'branch')
    const own = at < 0 ? parts : parts.slice(0, at || end)
    const where = at > 0 ? parts.slice(at, end) : []
    const say = (list) => phrase(list.flatMap(([ko]) => word(ko)))
    const brand = brands[own[0]?.[0]]
    const pieces = [brand, say(brand ? own.slice(1) : own), end >= 0 && branch(say(where), parts[end][0], at > 0), end >= 0 && say(parts.slice(end + 1))]
    return capital(pieces.filter(Boolean).join(' ').replace(/ (?=店|总店|總店|本店|直营店|直營店|直営店)/, '').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\(\)/g, '').replace(/\s+/g, ' ').trim())
  })

  /* ── 메뉴와 업종 ── */

  const dish = memo((name) => {
    if (!HANGUL.test(name)) return name
    if (words[name]) return words[name]
    if (/\s/.test(name)) {
      const list = splitWords(name)
      return phrase(list.map((w) => [dish(w), Boolean(words[w] ?? compound(w))]))
    }
    for (const [how, pattern] of COOKED) {
      if (!name.endsWith(how) || name.length === how.length) continue
      const base = compound(name.slice(0, -how.length))
      if (base) return pattern.replace('{}', line(base))
    }
    const parts = compound(name)
    return parts ? line(parts) : FOODS[name] ?? NAME_WORDS[name] ?? sound(name)
  })
  const menuName = memo((menu) => (menu ?? '').split(/[,.ㆍ·]/).map((m) => m.trim()).filter(Boolean).map((m) => capital(dish(m))).join(comma))
  const bizName = (name) => (name ? biz[name] ?? capital(dish(name.trim())) : '')

  /* ── 동네와 지도 ── */

  const placeName = (...names) => places(names.filter(Boolean)) // 큰 곳부터
  const mapName = memo((name) => {
    if (!HANGUL.test(name)) return name
    if (marks[name]) return marks[name]
    const street = name.match(/^(.*[로길])(\d+)(번?)길$/) ?? name.match(/^(.+?)(대로|로|길)$/) // 애월로1길, 일주서로
    if (street) return road(name, street, mapName) ?? inEnglish(name)
    const [ko, pattern] = SUFFIX.find(([ko]) => name.endsWith(ko) && name.length > ko.length) ?? []
    if (ko) {
      const [before, after] = pattern.split('{}')
      return glue([before.trim(), mapName(name.slice(0, -ko.length).trimEnd()), after.trim()]).replace(/ (?=-)/, '')
    }
    if (/^([가-힣]{2,}\d*[시읍면동리]|[가-힣]{1,3}[구군])$/.test(name)) return placeName(name)
    const parts = splitWords(name).flatMap((w) => pairs(w)).flatMap(([w]) => word(w))
    return capital(phrase(parts))
  })

  /* ── 검색: 그 언어로 적은 말을 DB에 있는 한국어로 ── */

  const lookup = memo(() => {
    const found = new Map()
    const add = (text, ko) => {
      const key = plain(text)
      if (key && !found.has(key)) found.set(key, ko)
    }
    for (const [text, ko] of Object.entries(aliases)) add(text, ko)
    for (const [ko, text] of Object.entries(brands)) add(text, ko.replace(/\(.*\)/, ''))
    for (const [ko, text] of Object.entries(words)) {
      add(text, ko)
      for (const part of text.split(/[（）]/)) if (part.length > 1) add(part, ko) // ボマル（巻貝）은 둘 다로 찾는다
    }
    for (const [ko, text] of towns ?? []) add(text, ko.length > 2 ? ko.slice(0, -1) : ko) // 涯月邑 → 애월
    for (const ko of PLACE_WORDS) for (const text of [place(ko), sound(ko)]) if (text) add(text, ko)
    return found
  })
  const longest = memo(() => Math.max(...[...lookup('').keys()].map((k) => k.length)))

  /** '黑猪肉 涯月' → '흑돼지 애월'. 모르는 말은 식당 이름과 영어로 찾아보고, 그래도 없으면 적은 그대로 찾는다 */
  function toKorean(text, stores = []) {
    if (!text || HANGUL.test(text)) return text
    const typed = plain(text)
    const whole = stores.find(({ store_name: name }) => name && plain(storeName(name)) === typed)
    if (whole) return whole.store_name
    const dictionary = lookup('')
    const letters = (ch) => ch !== undefined && /[\p{Script=Latin}\d]/u.test(ch)
    const found = []
    let rest = ''
    const flush = () => {
      const left = rest.trim()
      rest = ''
      if (!left) return
      if (/^[\x20-\x7e]+$/.test(left)) return found.push(fromEnglish(left, stores))
      const heard = stores.flatMap(({ store_name: name }) => (name ? storeWords(name) : [])).find(([ko]) => plain(sound(ko)) === left)
      found.push(heard ? heard[0] : left)
    }
    for (let at = 0; at < typed.length;) {
      let taken = 0
      // 로마자로 적는 말은 낱말 가운데에서 시작하거나 끝나지 않게 한다
      if (!(letters(typed[at]) && letters(typed[at - 1]))) {
        for (let n = Math.min(longest(''), typed.length - at); n > 0 && !taken; n--) {
          if (letters(typed[at + n - 1]) && letters(typed[at + n])) continue
          const ko = dictionary.get(typed.slice(at, at + n))
          if (ko === undefined) continue
          flush()
          if (ko) found.push(ko)
          taken = n
        }
      }
      if (!taken) rest += typed[at]
      at += taken || 1
    }
    flush()
    const useful = found.filter((ko) => !/^(식당|음식점|맛집|[市郡区區邑面洞里])$/.test(ko))
    return (useful.length ? useful : found).join(' ') || text
  }

  return { storeName, menuName, bizName, placeName, mapName, toKorean }
}

/** 한자로 적는 언어(중국어, 일본어)의 규칙. 앞말부터 적고 띄어 쓰지 않는다 */
export const hanRules = {
  phrase: (list) => glue(list.map(([text]) => text)),
  places: (place, fixed) => (names) => glue(names.map((name, i) => fixed[name] ?? splitWords(name).map((w, k, all) => place(w, k ? all[k - 1] : PROVINCE[names[i - 1]] ?? names[i - 1])).join(''))),
}
