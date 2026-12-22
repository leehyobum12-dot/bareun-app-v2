// shared/constants/map.js — 배경 지도 주소와 출처 표시
// 주소는 OSM 타일 이용 정책이 정한 것을 그대로 쓴다 (a·b·c 하위 도메인은 예고 없이 중단될 수 있음)
// https://operations.osmfoundation.org/policies/tiles/
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
