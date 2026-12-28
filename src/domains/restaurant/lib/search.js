// domains/restaurant/lib/search.js — 검색어를 낱말로 나누고, 낱말마다 찾아볼 칸을 정한다

const MAX_WORDS = 5;
// 식당을 고르는 데 쓸모가 없는 말. 다른 낱말이 함께 있을 때만 뺀다
const FILLERS = ['맛집', '추천', '근처', '주변', '식당', '음식점'];
const DONG_NUMBERS = { 1: '일', 2: '이', 3: '삼' };

/** '이도2동'처럼 숫자로 쓴 동네를 DB에 있는 '이도이동'으로 바꾼다 */
const spellDong = (word) => word.replace(/([가-힣])([1-3])(?=동$)/, (_, name, n) => name + DONG_NUMBERS[n]);

// 가게마다 다르게 적는 같은 말
const SPELLINGS = [['돈까스', '돈가스', '돈카츠'], ['짜장', '자장'], ['떡볶이', '떡볶기']];

/** 낱말과, 같은 말을 다르게 적은 것들. '흑돼지돈가스'는 '흑돼지돈까스'도 찾는다 */
export function spellings(word) {
  const group = SPELLINGS.find((same) => same.some((s) => word.includes(s)));
  if (!group) return [word];
  const mine = group.find((s) => word.includes(s));
  return [word, ...group.filter((s) => s !== mine).map((s) => word.replace(mine, s))];
}

/** 검색어의 낱말들. 식당은 이 낱말을 모두 가져야 한다 */
export function searchWords(keyword) {
  const words = [...new Set((keyword ?? '').split(/[\s,]+/).filter(Boolean).map(spellDong))];
  const useful = words.filter((w) => !FILLERS.includes(w));
  return (useful.length ? useful : words).slice(0, MAX_WORDS);
}

/** 한 글자('회', '면')는 '회천동', '표선면'에도 들어 있어 이름과 메뉴에서만 찾는다 */
export const searchColumns = (word) =>
  (word.length < 2
    ? ['store_name', 'main_menu']
    : ['store_name', 'main_menu', 'biz_type', 'certs', 'road_name', 'lot_num']);

/* ── 결과가 없을 때 비슷한 말 찾기 ── */

/** 한글을 자음과 모음으로 푼다. '헤'와 '해'가 한 글자 전체가 아니라 모음 하나만 다르다고 보기 위해서다 */
function letters(word) {
  return [...word].flatMap((ch) => {
    const n = ch.charCodeAt(0) - 0xac00;
    if (n < 0 || n > 11171) return [ch];
    const last = n % 28;
    return [`a${Math.floor(n / 588)}`, `b${Math.floor((n % 588) / 28)}`, ...(last ? [`c${last}`] : [])];
  });
}

/** 두 말에서 다른 자모의 수 (넣기, 빼기, 바꾸기) */
function difference(a, b) {
  let row = b.map((_, i) => i + 1);
  row.unshift(0);
  a.forEach((x, i) => {
    const next = [i + 1];
    b.forEach((y, j) => next.push(Math.min(row[j] + (x === y ? 0 : 1), row[j + 1] + 1, next[j] + 1)));
    row = next;
  });
  return row[b.length];
}

/**
 * 검색 결과가 없을 때 권할 말. 앱에 있는 메뉴와 동네 이름 가운데 자모가 한두 개만 다른 것으로 바꾼다.
 * @returns {string | null} 고친 검색어. 권할 것이 없으면 null
 */
export function suggestKeyword(keyword, stores, places = []) {
  const uses = new Map(places.map((p) => [p, 1]));
  for (const { main_menu: menu } of stores) {
    for (const name of (menu ?? '').split(/[,/·()\s]+/)) if (name.length > 1) uses.set(name, (uses.get(name) ?? 0) + 1);
  }
  const known = [...uses].map(([name, count]) => ({ name, count, letters: letters(name) }));
  let changed = false;
  const fixed = searchWords(keyword).map((word) => {
    if (word.length < 2 || known.some((k) => k.name.includes(word))) return word;
    const mine = letters(word);
    const limit = word.length > 3 ? 2 : 1;
    const best = known
      .filter((k) => Math.abs(k.letters.length - mine.length) <= limit)
      .map((k) => ({ ...k, far: difference(mine, k.letters) }))
      .filter((k) => k.far <= limit)
      .sort((a, b) => a.far - b.far || b.count - a.count)[0];
    if (!best) return word;
    changed = true;
    return best.name;
  });
  return changed ? fixed.join(' ') : null;
}
