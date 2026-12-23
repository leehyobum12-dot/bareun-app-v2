// domains/stamps/lib/stamps.js — 밥도장 세기
//
// 도장은 따로 저장하지 않고 다녀온 기록에서 센다. 기록을 지우면 도장도 그만큼 줄어든다.
// 식당이 받은 인증(CertBadge)과 헷갈리지 않게 '인증'이라는 말과 배지 모양을 쓰지 않는다.

import { districtOf, DISTRICTS } from '../../../shared/constants/region.js'

export const REGULAR = [3, 5, 10]
const PLACES = [5, 15, 30]
const PLACE_NAMES = { 5: '다섯 식당', 15: '열다섯 식당', 30: '서른 식당' }

/** have가 넘은 마지막 단계와 다음 단계 */
const level = (steps, have) => ({ done: steps.filter((s) => have >= s).pop(), next: steps.find((s) => have < s) })

export function countStamps({ places, keeper }) {
  const total = places.reduce((sum, p) => sum + p.visits, 0)
  const most = Math.max(0, ...places.map((p) => p.visits))
  const regulars = places.filter((p) => p.visits >= REGULAR[0])
  const districts = DISTRICTS.slice(1)
  const seen = districts.filter((d) => places.some((p) => districtOf(p) === d)).length
  const regular = level(REGULAR, most)
  const place = level(PLACES, places.length)

  const list = [
    { key: 'first', dish: 'rice', name: '첫 끼니', done: total > 0, text: total > 0 ? '처음 다녀왔어요' : '한 번 다녀오면' },
    {
      key: 'regular', dish: 'soup', name: '단골', done: Boolean(regular.done), level: regular.done,
      text: regular.done ? (regular.next ? `${most}번 · 다음은 ${regular.next}번` : `같은 곳 ${most}번`) : `같은 곳 ${most} / ${REGULAR[0]}번`,
    },
    {
      key: 'places', dish: 'fish', name: PLACE_NAMES[place.done ?? PLACES[0]], done: Boolean(place.done), level: place.done,
      text: place.next ? (place.done ? `${places.length}곳 · 다음은 ${place.next}곳` : `${places.length} / ${place.next}곳`) : `${places.length}곳`,
    },
    { key: 'round', icon: 'map-pin', name: '동네 한 바퀴', done: seen === districts.length, text: seen === districts.length ? districts.join(' · ') : `${seen} / ${districts.length} 지역` },
    { key: 'keeper', icon: 'flag', name: '정보 지킴이', done: keeper, text: keeper ? '식당 정보를 고쳤어요' : '틀린 정보를 알리면' },
  ]
  return { total, regulars: regulars.length, list }
}

/** 방금 새로 받거나 한 단계 오른 도장의 이름 */
export function newStamps(before, after) {
  const old = countStamps(before).list
  return countStamps(after).list.filter((s, i) => s.done && (!old[i].done || s.level !== old[i].level)).map((s) => s.name)
}
