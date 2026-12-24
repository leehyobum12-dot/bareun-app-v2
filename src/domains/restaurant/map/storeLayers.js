// domains/restaurant/map/storeLayers.js — 지도 위 식당 표시: 묶음(주황 동그라미와 수), 음식 핀, 고른 식당
import { dishKind } from '@/shared/utils/dish';
import { FONT_BOLD } from './style';
import { storeName } from '@/core/i18n';

export const STORES = 'stores';
export const CLUSTER = 'store-cluster';
export const PIN = 'store-pin';
export const PIN_ON = 'store-pin-on';

export const toGeoJSON = (stores) => ({
  type: 'FeatureCollection',
  features: stores.map((s) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
    properties: { id: String(s.id), name: storeName(s.store_name), dish: dishKind(s) },
  })),
});

const isGroup = ['has', 'point_count'];
const COUNT = ['get', 'point_count'];

const pinLayer = (id, on) => ({
  id,
  type: 'symbol',
  source: STORES,
  layout: {
    'icon-image': ['concat', 'dish-', ['get', 'dish'], on ? '-on' : ''],
    'icon-anchor': on ? 'bottom' : 'center',
    'icon-allow-overlap': true,
    'icon-size': ['interpolate', ['linear'], ['zoom'], 10, .72, 15, 1],
    'text-field': ['get', 'name'],
    'text-font': FONT_BOLD,
    'text-size': on ? 15 : 13,
    'text-anchor': 'top',
    'text-offset': on ? [0, .35] : [0, 1.7],
    'text-max-width': 8,
    'text-padding': 3,
    'text-optional': !on, // 이름이 겹치면 이름만 숨기고 그림은 남긴다
    'text-allow-overlap': on,
  },
  paint: { 'text-color': on ? '#A3350A' : '#2F1809', 'text-halo-color': '#fff', 'text-halo-width': 2 },
});

const CIRCLE = 'near-circle';
const nothing = { type: 'FeatureCollection', features: [] };

/** 내 위치 둘레의 찾는 범위. 위치가 없으면 지운다 */
export function showCircle(map, position, radius) {
  if (!position) return map.getSource(CIRCLE).setData(nothing);
  const [lat, lng] = position;
  const size = radius / 111195; // 위도 1도의 길이(m)
  const ring = Array.from({ length: 73 }, (_, i) => {
    const angle = (i * 5 * Math.PI) / 180;
    return [lng + (Math.sin(angle) * size) / Math.cos((lat * Math.PI) / 180), lat + Math.cos(angle) * size];
  });
  map.getSource(CIRCLE).setData({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } });
}

export function addStoreLayers(map, stores) {
  map.addSource(CIRCLE, { type: 'geojson', data: nothing });
  map.addLayer({ id: CIRCLE, type: 'fill', source: CIRCLE, paint: { 'fill-color': '#1C66A5', 'fill-opacity': .07 } });
  map.addLayer({ id: `${CIRCLE}-edge`, type: 'line', source: CIRCLE, paint: { 'line-color': '#1C66A5', 'line-width': 2, 'line-dasharray': [3, 2] } });
  map.addSource(STORES, { type: 'geojson', data: toGeoJSON(stores), cluster: true, clusterRadius: 46, clusterMaxZoom: 15 });
  const radius = ['step', COUNT, 17, 10, 20, 50, 25, 150, 31];
  map.addLayer({
    id: `${CLUSTER}-ring`, type: 'circle', source: STORES, filter: isGroup,
    paint: { 'circle-radius': ['+', radius, 5], 'circle-color': '#E8541F', 'circle-opacity': .2 },
  });
  map.addLayer({
    id: CLUSTER, type: 'circle', source: STORES, filter: isGroup,
    paint: { 'circle-radius': radius, 'circle-color': '#C8430C', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
  });
  map.addLayer({
    id: `${CLUSTER}-count`, type: 'symbol', source: STORES, filter: isGroup,
    layout: {
      'text-field': ['number-format', COUNT, { locale: 'ko-KR' }],
      'text-font': FONT_BOLD,
      'text-size': ['step', COUNT, 15, 50, 17, 150, 19],
      'text-allow-overlap': true,
      'text-padding': 14, // 동그라미 밑에 깔릴 동네 이름을 숨긴다
    },
    paint: { 'text-color': '#fff' },
  });
  map.addLayer(pinLayer(PIN, false));
  map.addLayer(pinLayer(PIN_ON, true));
  selectStore(map, null);
}

export function selectStore(map, id) {
  const selected = ['==', ['get', 'id'], String(id ?? '')];
  map.setFilter(PIN, ['all', ['!', isGroup], ['!', selected]]);
  map.setFilter(PIN_ON, ['all', ['!', isGroup], selected]);
}

/** 이름이 서로 겹쳐도 모두 보인다 (AI가 추천한 몇 곳만 남았을 때) */
export const showAllNames = (map, on) => map.setLayoutProperty(PIN, 'text-allow-overlap', on);
