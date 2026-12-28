// domains/stamps/lib/diary.js — 밥 일기의 달력 칸과 달 넘기기. 날짜는 '2026-12-26', 달은 '2026-12' 모양이다
import { tr } from '../../../core/i18n/index.js'
import { REGULAR } from './stamps.js'

export const MEMO_MAX = 100
/** 일기 하나에 적는 메뉴의 수와 종류마다 올리는 사진의 수. supabase/sql/diary_form.sql과 같다 */
export const MENU_MAX = 10
export const PHOTO_MAX = 4
export const MENU_NAME_MAX = 60

/** 느낌. 열쇠는 supabase/sql/visit_diary.sql의 feeling 값과 같다 */
export const feelings = () => [['again', tr('또 갈래요')], ['fine', tr('괜찮았어요')], ['meh', tr('아쉬웠어요')]]

export const addMonths = (month, n) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)
}

/** 일요일부터 시작하는 달력 칸. 앞의 빈칸은 null, 나머지는 그날의 날짜 */
export function monthCells(month) {
  const [y, m] = month.split('-').map(Number)
  const blanks = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return [...Array(blanks).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]
}

/** 몇 번째 간 날인지 알리는 말 */
export const nthText = (nth) =>
  nth === 1 ? tr('처음 간 곳') : nth === REGULAR[0] ? tr('{n}번째 방문 · 단골 도장을 받았어요', { n: nth }) : tr('{n}번째 방문', { n: nth })

const squeeze = (text) => text.replace(/\s+/g, ' ').trim()

/** 저장한 메뉴를 고치는 줄로. 가격은 적는 동안 글자로 둔다. typed는 이름을 직접 적는 줄이다 */
export const menuRows = (menus) => (menus ?? []).map(({ name, price }) => ({ name, price: price == null ? '' : String(price), typed: false }))

/** 적은 줄에서 저장할 메뉴. 다 비운 줄은 버리고, 이름 없이 가격만 적은 줄이 있으면 missing이 참이다 */
export function readMenus(rows) {
  const filled = rows.map(({ name, price }) => ({ name: squeeze(name), price: price ? Number(price) : null })).filter(({ name, price }) => name || price)
  return { menus: filled, missing: filled.some(({ name }) => !name) }
}

/** 가격을 아는 메뉴가 둘 이상일 때만 더한다. 하나면 그 가격이 곧 합계다 */
export function menuTotal(menus) {
  const prices = menus.map(({ price }) => price).filter(Boolean)
  return prices.length > 1 ? prices.reduce((sum, price) => sum + price, 0) : null
}

/** 사진 종류. 열쇠는 파일 이름에 들어가고 supabase/sql/diary_form.sql과 같다 */
export const photoKinds = () => [
  { key: 'people', name: tr('함께한 사람'), tip: tr('가족, 일행과 찍은 사진이에요. 나만 볼 수 있어요.') },
  { key: 'food', name: tr('음식과 메뉴'), tip: tr('마음에 들었던 메뉴를 남겨 보세요. 나만 볼 수 있어요.') },
]

/** 파일 이름 '회원 번호/기록 번호_종류_임의의 번호.jpg'에서 종류를 읽는다 */
export const photoKind = (path) => path.split('_')[1]

/** 사진 모아 보기: 일기를 사진 한 장씩으로 펴고 달마다 묶는다. 순서는 받은 그대로(최근 날짜부터). kind를 주면 그 종류만 */
export function photoMonths(entries, kind) {
  const months = []
  for (const entry of entries) {
    const paths = entry.photos.filter((path) => !kind || photoKind(path) === kind)
    if (!paths.length) continue
    const month = entry.on.slice(0, 7)
    if (months.at(-1)?.month !== month) months.push({ month, shots: [] })
    months.at(-1).shots.push(...paths.map((path) => ({ path, entry })))
  }
  return months
}
