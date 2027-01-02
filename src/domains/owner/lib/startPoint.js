// src/domains/owner/lib/startPoint.js — 주소로 지도의 시작 위치를 정한다
//
// 앱에 이미 있는 식당의 위치만 쓴다. 저장할 좌표가 아니라 사장님이 핀을 맞추기 시작할 곳이다.

import { shortProvince } from '../../restaurant/lib/regions.js'

/**
 * 우편번호 서비스가 준 시·군·구(city)에 맞는 지역. '중구'처럼 여러 도시에 있는 이름은 주소의 시·도로 가린다.
 * 주소에는 시·도가 '경기', '충북', '전남'처럼 줄여 적혀 있다
 * @param {{ province: string, sigungu: string }[]} regions store_regions가 준 지역
 */
export function regionsOf(regions, address, city) {
  const sido = String(address ?? '').trim().split(/\s+/)[0]
  const named = regions.filter((r) => r.sigungu === city)
  const here = named.filter((r) => sido && (r.province.includes(sido) || shortProvince(r.province) === sido))
  return here.length ? here : named
}

/** '제주시 애월읍 애월로1길 5-2' → { road: '애월로1길', number: 5 } */
export function parseRoad(address) {
  const m = String(address ?? '').match(/(\S+(?:로|길))\s*(?:지하\s*)?(\d+)/)
  return m && { road: m[1], number: Number(m[2]) }
}

const middle = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]

/**
 * stores: 같은 시의 식당 [{ road_name, emd, lat, lng }]
 * 같은 길에서 건물 번호가 가장 가까운 곳, 없으면 같은 동네의 가운데. 둘 다 없으면 null
 */
export function pickStart(stores, address, emd) {
  const target = parseRoad(address)
  const onRoad = target && stores
    .map((s) => ({ s, at: parseRoad(s.road_name) }))
    .filter(({ at }) => at?.road === target.road)
    .sort((a, b) => Math.abs(a.at.number - target.number) - Math.abs(b.at.number - target.number))[0]
  if (onRoad) return { lat: onRoad.s.lat, lng: onRoad.s.lng, precision: 'road' }

  const near = emd ? stores.filter((s) => s.emd === emd) : []
  if (near.length) return { lat: middle(near.map((s) => s.lat)), lng: middle(near.map((s) => s.lng)), precision: 'area' }
  // 지도 위치를 모르는 동네도 시까지는 보여 준다
  if (stores.length) return { lat: middle(stores.map((s) => s.lat)), lng: middle(stores.map((s) => s.lng)), precision: 'city' }
  return null
}
