// domains/restaurant/map/buildings.js — 가까이서 볼 때 건물을 입체로 세운다. 손님이 '평면'을 고르면 이 기기에 기억한다
import { AREAS } from './areas';

const KEY = 'flatMap';
const TILT = 45;
const RISE_ZOOM = 15.8; // 이보다 가까우면 지도를 기울인다. 건물은 style.js에서 조금 먼저 올라온다

export function wantsFlat() {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}
export function rememberFlat(flat) {
  try { if (flat) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* 저장소를 막아 둔 브라우저 */ }
}

/** 지금 보는 곳에 높이가 든 건물 자료가 있고, 건물이 보일 만큼 가까운지 */
export function canRise(map) {
  const { lng, lat } = map.getCenter();
  return map.getZoom() >= RISE_ZOOM
    && AREAS.some(({ heights, box: [west, south, east, north] }) => heights && lng >= west && lng <= east && lat >= south && lat <= north);
}

/** 확대한 정도와 고른 모양에 맞춰 건물을 세우거나 눕힌다 */
export function raise(map, flat) {
  const up = !flat && canRise(map);
  if ((map.getLayoutProperty('building-3d', 'visibility') !== 'none') !== up) map.setLayoutProperty('building-3d', 'visibility', up ? 'visible' : 'none');
  const pitch = up ? TILT : 0;
  if (Math.abs(map.getPitch() - pitch) > 1) map.easeTo({ pitch, duration: 500 }, { resized: true }); // 손님이 옮긴 것이 아니므로 목록을 바꾸지 않는다
}
