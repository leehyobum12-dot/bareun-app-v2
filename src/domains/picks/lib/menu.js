// 메뉴 고르기: 음식 고르기, 돌리기, 투표 링크. 음식은 FOODS의 dish 이름으로 다룬다
import { FOODS } from '../../restaurant/constants.js'
import { MAX_PICKS } from './draw.js'

export const MIN_MENUS = 2
export const MAX_MENUS = MAX_PICKS

export const foodOf = (dish) => FOODS.find((f) => f.dish === dish)

/** 무엇을 골랐는지는 식당 투표처럼 주소의 # 뒤에만 둔다. 모양: #rice.soup */
export const menuPath = (id, dishes) => `/menu/${id}#${dishes.join('.')}`

/** # 뒤의 음식들. 잘렸거나 모르는 음식이 있으면 null */
export function readMenuHash(hash) {
  const dishes = hash.replace(/^#/, '').split('.')
  const ok = dishes.length >= MIN_MENUS && dishes.length <= MAX_MENUS && dishes.every(foodOf) && new Set(dishes).size === dishes.length
  return ok ? dishes : null
}

const HOPS = 14 // 적어도 이만큼 옮겨 다닌 뒤 멈춘다

/** 돌리는 동안 차례로 켤 음식들. 하나를 고르게 뽑고, 그 음식에서 멈추도록 거꾸로 센다 */
export function spinPath(dishes, random = Math.random) {
  const winner = Math.floor(random() * dishes.length)
  return Array.from({ length: HOPS + 1 }, (_, i) => dishes[(winner + (HOPS - i) * (dishes.length - 1)) % dishes.length])
}

/** i번째 음식에 머무는 시간(ms). 뒤로 갈수록 느려진다 */
export const hopTime = (i) => 50 + Math.round(230 * (i / HOPS) ** 2)
