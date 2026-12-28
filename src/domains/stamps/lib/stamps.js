// domains/stamps/lib/stamps.js — 밥도장, 등급, 전문 뱃지, 이번 달 목표 세기
//
// 모두 따로 저장하지 않고 다녀온 기록에서 센다. 기록을 지우면 그만큼 줄어들고, 오래 안 와도 내려가지 않는다.
// 식당이 받은 인증(CertBadge)과 헷갈리지 않게 '인증'이라는 말과 배지 모양을 쓰지 않는다.

import { districtOf, DISTRICTS } from '../../../shared/constants/region.js'
import { placeName, tr } from '../../../core/i18n/index.js'

export const REGULAR = [3, 5, 10]
export const PLACES = [5, 15, 30]
const PLACE_NAMES = { 5: '밥집 나들이', 15: '밥집 탐험가', 30: '밥집 박사' }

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
    { key: 'first', dish: 'rice', name: tr('첫 끼니'), done: total > 0, text: total > 0 ? tr('처음 다녀왔어요') : tr('한 번 다녀오면') },
    {
      key: 'regular', dish: 'soup', name: tr('단골'), done: Boolean(regular.done), level: regular.done,
      text: regular.done ? (regular.next ? tr('{most}번 · 다음은 {next}번', { most, next: regular.next }) : tr('같은 곳 {most}번', { most })) : tr('같은 곳 {most} / {need}번', { most, need: REGULAR[0] }),
    },
    {
      key: 'places', dish: 'fish', name: tr(PLACE_NAMES[place.done ?? PLACES[0]]), done: Boolean(place.done), level: place.done,
      text: place.next ? (place.done ? tr('{places}곳 · 다음은 {next}곳', { places: places.length, next: place.next }) : tr('{places} / {next}곳', { places: places.length, next: place.next })) : tr('{places}곳', { places: places.length }),
    },
    { key: 'round', icon: 'map-pin', name: tr('동네 한 바퀴'), done: seen === districts.length, text: seen === districts.length ? districts.map((d) => placeName(d)).join(' · ') : tr('{seen} / {districts} 지역', { seen, districts: districts.length }) },
    { key: 'keeper', icon: 'flag', name: tr('정보 지킴이'), done: keeper, text: keeper ? tr('식당 정보를 고쳤어요') : tr('틀린 정보를 알리면') },
  ]
  return { total, regulars: regulars.length, list }
}

// 등급은 밥상에 반찬이 느는 순서. 도장의 '단골'(같은 곳 3번)과 헷갈리지 않게 단골이라는 말을 쓰지 않는다
export const GRADES = [
  { min: 1, name: '한 그릇', sides: 0 },
  { min: 5, name: '3첩 밥상', sides: 3 },
  { min: 15, name: '5첩 밥상', sides: 5 },
  { min: 40, name: '7첩 밥상', sides: 7 },
  { min: 100, name: '9첩 밥상', sides: 9 },
]

/** 다녀올 때마다 1점, 처음 간 식당이면 1점 더 */
export function gradeOf({ places }) {
  const points = places.reduce((sum, p) => sum + p.visits + 1, 0)
  const now = GRADES.filter((g) => points >= g.min).pop()
  const next = GRADES.find((g) => points < g.min)
  return { points, now, next, left: next ? next.min - points : 0 }
}

export const GUIDE = [3, 7, 15]

/**
 * 전문 뱃지 '동네 길잡이': 한 동네에서 서로 다른 식당 몇 곳에 다녀왔는지.
 * 음식 종류로는 나누지 않는다. 대표 메뉴가 없는 식당이 많아(2026년 12월 1,367곳 가운데 966곳) 다녀와도 세지 못한다.
 */
export function guideBadges({ places }) {
  const count = {}
  for (const { emd } of places) if (emd) count[emd] = (count[emd] ?? 0) + 1
  const all = Object.entries(count).sort((a, b) => b[1] - a[1]).map(([emd, have]) => {
    const { done, next } = level(GUIDE, have)
    return { key: emd, icon: 'map-pin', name: tr('{emd} 길잡이', { emd: placeName(emd) }), done: Boolean(done), level: done, text: next ? (done ? tr('{have}곳 · 다음은 {next}곳', { have, next }) : tr('{have} / {next}곳', { have, next })) : tr('{have}곳', { have }) }
  })
  // 받은 것은 모두, 모으는 중인 것은 가까운 세 동네만
  return [...all.filter((b) => b.done), ...all.filter((b) => !b.done).slice(0, 3)]
}

export const MONTH_GOAL = 2

/** 이번 달에 처음 간 식당 수와, 지금까지 목표를 이룬 달의 수 */
export function monthGoal({ places, today }) {
  const count = {}
  for (const { first } of places) if (first) count[first.slice(0, 7)] = (count[first.slice(0, 7)] ?? 0) + 1
  return { have: count[today.slice(0, 7)] ?? 0, months: Object.values(count).filter((n) => n >= MONTH_GOAL).length }
}

/** 방금 다녀온 기록으로 새로 이룬 것을 알리는 말 */
export function visitNews(before, after) {
  const stamps = newStamps(before, after)
  const old = guideBadges(before)
  const guide = guideBadges(after).find((b) => b.done && b.level !== old.find((o) => o.key === b.key)?.level)
  const grade = gradeOf(after).now
  const goal = monthGoal(after).have >= MONTH_GOAL && monthGoal(before).have < MONTH_GOAL
  return [
    stamps.length > 0 && tr('{stamps} 도장을 찍었어요!', { stamps: stamps.join(', ') }),
    guide && (guide.level > GUIDE[0] ? tr('{name} 뱃지를 {level}곳으로 올렸어요!', guide) : tr('{name} 뱃지를 받았어요!', guide)),
    grade && grade !== gradeOf(before).now && tr('이제 \'{name}\' 등급이에요.', { name: tr(grade.name) }),
    goal && tr('이번 달 목표도 이뤘어요.'),
  ].filter(Boolean).join(' ') || tr('다녀온 기록을 남겼어요.')
}

/** 방금 찍은 도장 그림. 새로 받거나 오른 것이 있으면 그 도장, 없으면 밥그릇 (components/mobile/Seal.jsx) */
export function newSeal(before, after) {
  const old = [...countStamps(before).list, ...guideBadges(before)]
  const isNew = (s) => s.done && s.level !== old.find((o) => o.key === s.key && o.done)?.level
  const stamp = countStamps(after).list.find((s, i) => s.done && (!old[i].done || isNew(s)))
  if (stamp) return { name: stamp.key, level: stamp.level }
  const guide = guideBadges(after).find(isNew)
  return guide ? { name: 'guide', level: guide.level } : { name: 'first' }
}

/** 방금 새로 받거나 한 단계 오른 도장의 이름 */
export function newStamps(before, after) {
  const old = countStamps(before).list
  return countStamps(after).list.filter((s, i) => s.done && (!old[i].done || s.level !== old[i].level)).map((s) => s.name)
}
