// 공공 자료에 적힌 영업시간, 휴무, 가격을 화면에 맞게 다듬는다 (supabase/sql/store_facts.sql)
import { isTranslated, locale, tr } from '../../../core/i18n/index.js'

/** 자료는 줄바꿈이 사라진 채 한 줄로 온다: '[평일]11:30~20:45- 준비시간 15:45~17:30[주말]- 11:00~20:30' */
export const hourLines = (text) =>
  String(text ?? '')
    .replace(/<[^>]*>/g, '\n')
    .replace(/\[([^\]]*)\]\s*(?:-\s*)?/g, '\n$1 ')
    .replace(/(^|\n)\s*-\s*/g, '$1')
    .replace(/\s*-\s+(?=[^\d\s])/g, '\n') // '11:00 - 21:00'처럼 시간 사이에 쓴 줄표는 나누지 않는다
    .replace(/\s*※\s*/g, '\n')
    .replace(/\s\/\s(?=[월화수목금토일](?:[~,\s]|요일))/g, '\n')
    .split('\n').map((line) => line.replace(/\s*~\s*/g, '~').replace(/\s+/g, ' ').trim()).filter(Boolean)

const DAYS = '일월화수목금토'
const weekday = (day, style) => new Date(Date.UTC(2023, 0, 1 + DAYS.indexOf(day))).toLocaleDateString(locale(), { weekday: style, timeZone: 'UTC' })

/** 자주 나오는 말만 옮긴다. 모르는 말이 남으면 뜻이 섞이지 않게 한국어 그대로 둔다 */
function translated(line) {
  const words = [
    [/준비\s?시간|브레이크\s?타임/g, tr('준비시간')], [/마지막 주문|라스트\s?오더/g, tr('마지막 주문')],
    [/연중무휴/g, tr('연중무휴')], [/매일/g, tr('매일')], [/평일/g, tr('평일')], [/주말/g, tr('주말')], [/매주/g, tr('매주')],
  ]
  const text = words.reduce((all, [word, to]) => all.replace(word, to), line)
    .replace(/([월화수목금토일])요일/g, (_, day) => weekday(day, 'long'))
    .replace(/(?<![가-힣])[월화수목금토일](?![가-힣])/g, (day) => weekday(day, 'short'))
    .replace(/([每週])\s/g, '$1') // 중국어와 일본어는 '매주'와 요일을 붙여 쓴다
  return /[가-힣]/.test(text) ? null : text
}

/** 화면에 적을 줄. korean이면 한국어가 그대로 남은 줄이다 */
export const factLines = (text) => hourLines(text).map((line) => {
  const other = isTranslated() ? translated(line) : null
  return { text: other ?? line, korean: isTranslated() && !other }
})

const same = (name) => name.replace(/\s/g, '')

/** 대표 메뉴에 가격을 붙이고, 대표 메뉴에 없는 것은 뒤에 더한다 */
export function menuPrices(menus, prices) {
  const left = [...(prices ?? [])]
  const take = (menu) => {
    const at = left.findIndex(({ name }) => same(name) === same(menu))
    return at < 0 ? null : left.splice(at, 1)[0].price
  }
  const list = menus.map((name) => ({ name, price: take(name) }))
  return [...list, ...left.filter(({ name }, i) => left.findIndex((x) => same(x.name) === same(name)) === i)]
}
