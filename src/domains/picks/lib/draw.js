// '오늘 여기 어때요'에서 식당 고르기. 모두 이 기기에서 고르고 서버에 알리지 않는다
import { distanceMeters } from '../../../core/utils/distance.js'
import { officialCerts } from '../../../shared/utils/certs.js'
import { sodiumLevel } from '../../../shared/utils/sodium.js'

export const DRAW_SIZE = 3
export const MAX_PICKS = 5 // 투표에 넣을 수 있는 수. DB의 start_group_pick과 같은 값
const TOGETHER_METERS = 5000 // 세 곳이 제주 끝과 끝에 흩어지지 않게 서로 이 거리 안에서 먼저 고른다

/** 뽑을 수 있는 식당: 공공 지정이 있고 나트륨이 '높음'이 아니며 오늘 쉬지 않는 곳 (오늘의 인증 밥상과 같은 기준) */
export const isDrawable = (store, off) =>
  officialCerts(store.certs).length > 0 && sodiumLevel(store.est_sodium_mg)?.cls !== 'na-danger' && off !== 'closed' && off !== 'sold_out'

const isNear = (a, b) => Boolean(a?.lat && a.lng && b.lat && b.lng) && distanceMeters([a.lat, a.lng], [b.lat, b.lng]) <= TOGETHER_METERS

/**
 * 빈자리(null)를 채운다. 채워진 자리는 그대로 두고, 적어도 DRAW_SIZE곳이 되게 한다.
 * 아직 안 나온 곳, 이미 고른 곳과 가까운 곳, 다른 음식 순서로 좁히고 맞는 곳이 없으면 그 조건만 넘어간다.
 */
export function draw({ pool, slots, seen, kindOf, random = Math.random }) {
  const picked = [...slots]
  while (picked.length < DRAW_SIZE) picked.push(null)
  picked.forEach((slot, i) => {
    if (slot) return
    const chosen = picked.filter(Boolean)
    const kinds = chosen.map(kindOf)
    let from = pool.filter((store) => !chosen.some((c) => c.id === store.id))
    for (const fits of [
      (store) => !seen.has(store.id),
      (store) => isNear(chosen[0], store),
      (store) => !kinds.includes(kindOf(store)),
    ]) {
      const left = from.filter(fits)
      if (left.length) from = left
    }
    picked[i] = from[Math.floor(random() * from.length)] ?? null
  })
  return picked.filter(Boolean)
}
