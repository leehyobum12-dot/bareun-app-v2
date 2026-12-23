// 한글을 소리 나는 대로 로마자로 적는다 (국립국어원 '국어의 로마자 표기법', 문화체육관광부 고시)
// 이어 읽을 때 바뀌는 소리까지 적는다: 한림 Hallim, 법환 Beophwan, 독립문 Dongnimmun
const START = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h']
const MIDDLE = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i']
// 받침 28개가 말끝에서 나는 소리와, 뒤에 모음이 올 때 [남는 소리, 넘어가는 소리]
const END = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't']
const LINK = ['', 'g', 'kk', 'k|s', 'n', 'n|j', 'n', 'd', 'r', 'l|g', 'l|m', 'l|b', 'l|s', 'l|t', 'l|p', 'r', 'm', 'b', 'p|s', 's', 'ss', 'ng', 'j', 'ch', 'k', 't', 'p', '']
const H = 18
const SILENT = 11

const read = (ch) => {
  const n = ch.charCodeAt(0) - 0xac00
  return n < 0 || n > 11171 ? null : { start: Math.floor(n / 588), middle: Math.floor((n % 588) / 28), end: n % 28 }
}

/** 앞 글자의 받침과 뒷 글자의 첫소리가 만나 나는 소리 */
function join(end, start) {
  if (start === SILENT) return LINK[end].replace('|', '')
  const last = END[end]
  let first = START[start]
  if (!last) return first
  if (start === H) return last + first // 체언에서는 ㅎ을 살려 적는다: 묵호 Mukho
  if (first === 'n' || first === 'm') {
    if (last === 'l') return first === 'n' ? 'll' : `l${first}`
    return ({ k: 'ng', t: 'n', p: 'm' }[last] ?? last) + first
  }
  if (first === 'r') {
    if (last === 'l' || last === 'n') return 'll'
    return `${{ k: 'ng', t: 'n', p: 'm' }[last] ?? last}n`
  }
  return last + first
}

/** 한글이 아닌 글자는 그대로 둔다 */
export function romanize(text) {
  let out = ''
  let before = null
  for (const ch of text) {
    const now = read(ch)
    if (!now) {
      out += (before ? END[before.end] : '') + ch
    } else {
      out += (before ? join(before.end, now.start) : START[now.start]) + MIDDLE[now.middle]
    }
    before = now
  }
  return out + (before ? END[before.end] : '')
}

export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)
