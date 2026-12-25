// 중국어 간체와 번체가 함께 쓰는 규칙. 동네는 한자 이름으로, 그 밖의 고유한 말은 로마자로 적는다
import { hanRules, latin, makeNames, readPlaces } from './names.js'

const UNIT = '시군구읍면동리가'

/** @param {Record<string, string>} t 단위와 지점처럼 간체와 번체의 글자가 다른 말 */
export function makeChinese(dict, places, t, aliases) {
  const PLACES = readPlaces(places)
  const FIXED = t.fixed
  const base = (ko) => {
    for (const unit of '시구군동읍면') {
      const name = PLACES.get(ko + unit)
      if (name) return name.slice(0, -1)
    }
    return null
  }
  const place = (name, before = '') => {
    const known = FIXED[name] ?? PLACES.get(`${before.split(' ').at(-1)} ${name}`) ?? PLACES.get(name)
    if (known) return known
    const [, town, no] = name.match(/^(.+동|.+로)(\d)가$/) ?? [] // 성수동1가, 종로3가
    if (town) return `${place(town, before)}${no}${t.가}`
    const [, stem, num, unit] = name.match(/^([가-힣]+?)(\d*)([시군구읍면동리])$/) ?? []
    return stem ? `${latin(stem)}${num}${t[unit]}` : base(name) ?? latin(name)
  }
  return makeNames(dict, {
    ...hanRules,
    sound: latin,
    place: (ko) => FIXED[ko] ?? (UNIT.includes(ko.at(-1)) ? PLACES.get(ko) : null) ?? base(ko),
    places: hanRules.places(place, FIXED),
    road: (name, [, start, kind, beon], mapName) => (/^\d/.test(kind)
      ? `${mapName(start)}${kind}${beon && t.번}${t.길}`
      : `${PLACES.get(start + kind) ?? (base(start) ?? latin(start)) + t[kind]}`),
    branch: (where, kind) => where + { 점: '店', 본점: t.본점, 직영점: t.직영점 }[kind],
    unit: (n, unit) => ({ 층: `${n}${t.층}`, 호: `${n}${t.호}`, 가: `${n}${t.가}`, 시: n === '24' ? t['24시'] : `${n}${t.시각}`, 시간: `${n}${t.시간}`, 분: `${n}分` })[unit],
    comma: '、',
    plain: (text) => text.toLowerCase().replace(/[^\p{L}\d]/gu, ''),
    aliases,
    towns: [...PLACES].filter(([ko]) => !ko.includes(' ')),
  })
}
