// 한글을 소리 나는 대로 가타카나로 적는다. 이어 읽을 때 바뀌는 소리와 낱말 가운데의 울림소리까지 적는다: 강남 カンナム, 종로 チョンノ
const ROWS = { // 아 이 우 에 오 야 유 요 와 위 웨 워
  k: 'カ キ ク ケ コ キャ キュ キョ クァ クィ クェ クォ', g: 'ガ ギ グ ゲ ゴ ギャ ギュ ギョ グァ グィ グェ グォ', n: 'ナ ニ ヌ ネ ノ ニャ ニュ ニョ ヌァ ヌィ ヌェ ヌォ',
  t: 'タ ティ トゥ テ ト ティャ テュ ティョ トゥァ トゥィ トゥェ トゥォ', d: 'ダ ディ ドゥ デ ド ディャ デュ ディョ ドゥァ ドゥィ ドゥェ ドゥォ', r: 'ラ リ ル レ ロ リャ リュ リョ ルァ ルィ ルェ ルォ', m: 'マ ミ ム メ モ ミャ ミュ ミョ ムァ ムィ ムェ ムォ',
  b: 'バ ビ ブ ベ ボ ビャ ビュ ビョ ブァ ブィ ブェ ブォ', p: 'パ ピ プ ペ ポ ピャ ピュ ピョ プァ プィ プェ プォ', s: 'サ シ ス セ ソ シャ シュ ショ スァ スィ スェ スォ', '': 'ア イ ウ エ オ ヤ ユ ヨ ワ ウィ ウェ ウォ',
  j: 'ジャ ジ ジュ ジェ ジョ ジャ ジュ ジョ ジュァ ジュィ ジュェ ジュォ', c: 'チャ チ チュ チェ チョ チャ チュ チョ チュァ チュィ チュェ チュォ', h: 'ハ ヒ フ ヘ ホ ヒャ ヒュ ヒョ ファ フィ フェ フォ',
}
const KANA = Object.fromEntries(Object.entries(ROWS).map(([k, row]) => [k, row.split(' ')]))
const START = ['k', 'K', 'n', 't', 'T', 'r', 'm', 'p', 'P', 's', 'S', '', 'c', 'C', 'C', 'K', 'T', 'P', 'h'] // 큰 글자는 울리지 않는 소리
const VOICED = { k: 'g', t: 'd', p: 'b', c: 'j' }
const MIDDLE = [0, 3, 5, 3, 4, 3, 7, 3, 4, 8, 10, 10, 7, 2, 11, 10, 9, 6, 2, 9, 1] // ㅏ부터 ㅣ까지가 위 줄의 몇 번째인지
const YE = 7 // ㅖ
const UI = 19 // ㅢ
const SILENT = 11
// 받침 28개가 말끝에서 나는 소리와, 뒤에 모음이 올 때 [남는 소리, 넘어가는 소리]
const END = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't']
const LINK = ['', '|k', '|K', 'k|s', '|n', 'n|c', '|n', '|t', '|r', 'l|k', 'l|m', 'l|p', 'l|s', 'l|T', 'l|P', '|r', '|m', '|p', 'p|s', '|s', '|S', 'ng|', '|c', '|C', '|K', '|T', '|P', '|']
const TAIL = { '': '', k: 'ク', n: 'ン', t: 'ッ', l: 'ル', m: 'ム', p: 'プ', ng: 'ン' }
const NASAL = { k: 'ng', t: 'n', p: 'm' }

const read = (ch) => {
  const n = ch.charCodeAt(0) - 0xac00
  return n < 0 || n > 11171 ? null : { start: Math.floor(n / 588), middle: Math.floor((n % 588) / 28), end: n % 28 }
}

/** 한글이 아닌 글자는 그대로 둔다 */
export function katakana(text) {
  const syllables = [...text].map((ch) => read(ch) ?? ch)
  let out = ''
  let moved = null // 앞 글자의 받침이 넘어온 첫소리
  syllables.forEach((now, i) => {
    if (typeof now === 'string') {
      out += now
      moved = null
      return
    }
    const next = typeof syllables[i + 1] === 'object' ? syllables[i + 1] : null
    const before = i > 0 && typeof syllables[i - 1] === 'object'
    let start = moved ?? { sound: START[now.start], voiced: before }
    if (start.voiced && VOICED[start.sound]) start = { sound: VOICED[start.sound] }
    const vowel = now.middle === UI && start.sound ? 1 : MIDDLE[now.middle]
    out += now.middle === YE && !start.sound ? 'イェ' : KANA[start.sound.toLowerCase()][vowel]

    let last = END[now.end]
    moved = null
    if (next?.start === SILENT) {
      const [stay, over] = LINK[now.end].split('|')
      last = stay
      if (now.end) moved = { sound: over, voiced: !stay || stay === 'n' || stay === 'l' }
    } else if (next && last) {
      let sound = START[next.start]
      if ('nmr'.includes(sound) && sound && NASAL[last]) last = NASAL[last]
      if (sound === 'r') sound = last === 'l' || last === 'n' ? 'r' : 'n'
      if (sound === 'n' && last === 'l') sound = 'r'
      if (sound === 'r' && last === 'n') last = 'l'
      moved = { sound, voiced: ['n', 'm', 'ng', 'l'].includes(last) }
    }
    out += TAIL[last]
  })
  return out
}
