// 손님이 알려 준 메뉴와 가격. 서버의 검사(supabase/sql/menu_tips.sql)와 같은 기준으로 먼저 확인한다
import { tr } from '../../../core/i18n/index.js'
import { sameMenu } from './facts.js'

export const TIP_ROWS = 10
export const NAME_MAX = 20
/** 서버가 받는 이름. 자료에서 온 긴 이름이나 모르는 기호가 든 이름은 가격을 묻지 않는다 */
const fits = ({ name }) => name.length <= NAME_MAX && /^[가-힣a-zA-Z0-9 ()/&+.,·%~-]+$/.test(name)
const PRICE_MIN = 500
const PRICE_MAX = 990000

/** '12,000원'처럼 적어도 숫자만 남긴다 */
export const digits = (text) => String(text).replace(/\D/g, '').replace(/^0+/, '').slice(0, 6)

export const blankRow = () => ({ name: '', price: '' })

/** 창을 열 때의 줄. 전에 내가 알려 준 가격은 채워 두고, 다른 곳에서 온 가격은 '맞아요'로 확인만 하게 둔다 */
export function startRows(menus, mine) {
  const own = (name) => mine?.find((tip) => sameMenu(tip.name) === sameMenu(name))
  const known = [...menus.map(({ name, price }) => ({ name, price })), ...(mine ?? []).filter((tip) => !menus.some(({ name }) => sameMenu(name) === sameMenu(tip.name))).map(({ name }) => ({ name, price: null }))].filter(fits)
  if (!known.length) return [blankRow(), blankRow()]
  return known.slice(0, TIP_ROWS).map(({ name, price }) => {
    const before = String(own(name)?.price ?? '')
    return { name, price: before, before, known: true, guess: price && String(price) !== before ? String(price) : null }
  })
}

/** 적은 줄에서 보낼 것과, 먼저 고쳐야 할 것 한 가지. 전에 알려 준 가격을 지우면 price가 null이다 */
export function readTips(rows) {
  const changed = rows.map((row) => ({ ...row, name: row.name.replace(/\s+/g, ' ').trim() })).filter((row) => row.price !== (row.before ?? ''))
  const wrong = changed.some(({ price }) => price && (Number(price) < PRICE_MIN || Number(price) > PRICE_MAX))
  const error = changed.some(({ name }) => !name) ? tr('가격만 적은 줄에 메뉴 이름을 적어 주세요.')
    : wrong ? tr('가격을 다시 확인해 주세요.')
      : null
  return { tips: changed.filter(({ name }) => name).map(({ name, price }) => ({ name, price: price ? Number(price) : null })), error }
}
