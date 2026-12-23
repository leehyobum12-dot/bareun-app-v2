// shared/constants/map.js — 사장님이 가게 위치를 정하는 지도(PinPicker)의 배경 그림과 출처 표시
// 전국 주소를 다뤄야 해서 제주만 있는 홈 지도(domains/restaurant/map)와 따로 쓴다
// 주소는 OSM 타일 이용 정책이 정한 것을 그대로 쓴다 (a·b·c 하위 도메인은 예고 없이 중단될 수 있음)
// https://operations.osmfoundation.org/policies/tiles/
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
