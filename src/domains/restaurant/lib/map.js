// domains/restaurant/lib/map.js — 지도 공통 설정
import L from 'leaflet';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// 마커 그림은 앱에 함께 담는다. 외부 CDN이 느리거나 막혀도 표시가 사라지지 않는다.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow });

// 주소는 OSM 타일 이용 정책이 정한 것을 그대로 쓴다 (a·b·c 하위 도메인은 예고 없이 중단될 수 있음)
// https://operations.osmfoundation.org/policies/tiles/
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
