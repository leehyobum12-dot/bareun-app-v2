// domains/restaurant/map/storeLayers.js — 지도 위 식당 표시: 묶음(흰 동그라미와 수), 음식 핀(나트륨 테두리), 고른 식당
import { dishKind } from '@/shared/utils/dish';
import { sodiumLevel } from '@/shared/utils/sodium';
import { FONT, FONT_BOLD } from './style';
import { token } from './tokens';
import { storeName, tr } from '@/core/i18n';

export const STORES = 'stores';
export const CLUSTER = 'store-cluster';
export const PIN = 'store-pin';
export const PIN_ON = 'store-pin-on'; // 묶음 안에 있어도 보이도록 자료를 따로 둔다

export const toGeoJSON = (stores) => ({
  type: 'FeatureCollection',
  features: stores.map((s) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
    properties: { id: String(s.id), name: storeName(s.store_name), dish: dishKind(s), ...sodiumOf(s) },
  })),
});

/** 핀 그림에 쓰는 구간(na)과 고른 핀 이름 아래 적는 글(naText). 모르면 표시하지 않는다(목록 카드와 같다) */
function sodiumOf(s) {
  const level = sodiumLevel(s.est_sodium_mg);
  if (!level) return { na: 'none', naText: '' };
  return { na: level.cls.replace('na-', ''), naText: tr('나트륨 {label}', { label: tr(level.label) }) };
}

const isGroup = ['has', 'point_count'];
const COUNT = ['get', 'point_count'];

/** 식당 핀. on이면 고른 식당처럼 크게 */
export const pinLayer = (id, on, source = STORES) => ({
  id,
  type: 'symbol',
  source,
  layout: {
    'icon-image': ['concat', 'dish-', ['get', 'dish'], '-', ['get', 'na'], on ? '-on' : ''],
    'icon-anchor': on ? 'bottom' : 'center',
    'icon-allow-overlap': true,
    'icon-size': ['interpolate', ['linear'], ['zoom'], 10, .72, 15, 1],
    // 고른 식당은 이름 아래에 나트륨 구간을 글자로도 적는다. 색만으로 알리지 않는다
    'text-field': on
      ? ['case', ['==', ['get', 'naText'], ''],
        ['get', 'name'],
        ['format', ['get', 'name'], {}, '\n', {}, ['get', 'naText'], { 'font-scale': .8, 'text-font': ['literal', FONT] }]]
      : ['get', 'name'],
    'text-font': FONT_BOLD,
    'text-size': on ? 15 : 13,
    'text-anchor': 'top',
    'text-offset': on ? [0, .35] : [0, 1.7],
    'text-max-width': 8,
    'text-padding': 3,
    'text-optional': !on, // 이름이 겹치면 이름만 숨기고 그림은 남긴다
    'text-allow-overlap': on,
  },
  paint: { 'text-color': token(on ? '--brand-700' : '--ink-900'), 'text-halo-color': token('--surface'), 'text-halo-width': 2 },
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
  const info = token('--info-600');
  map.addLayer({ id: CIRCLE, type: 'fill', source: CIRCLE, paint: { 'fill-color': info, 'fill-opacity': .07 } });
  map.addLayer({ id: `${CIRCLE}-edge`, type: 'line', source: CIRCLE, paint: { 'line-color': info, 'line-width': 2, 'line-dasharray': [3, 2] } });
  map.addSource(STORES, { type: 'geojson', data: toGeoJSON(stores), cluster: true, clusterRadius: 46, clusterMaxZoom: 15 });
  // 묶음은 흰 동그라미에 주황 테두리와 수. 넓은 주황 면이 핀과 나트륨 신호를 가리지 않게 한다
  const radius = ['step', COUNT, 16, 10, 19, 50, 22, 150, 26];
  map.addLayer({
    id: `${CLUSTER}-shadow`, type: 'circle', source: STORES, filter: isGroup,
    paint: { 'circle-radius': ['+', radius, 3], 'circle-color': '#000', 'circle-opacity': .14, 'circle-blur': .6, 'circle-translate': [0, 1.5] },
  });
  map.addLayer({
    id: CLUSTER, type: 'circle', source: STORES, filter: isGroup,
    paint: { 'circle-radius': radius, 'circle-color': token('--surface'), 'circle-stroke-color': token('--brand-600'), 'circle-stroke-width': 2.5 },
  });
  map.addLayer({
    id: `${CLUSTER}-count`, type: 'symbol', source: STORES, filter: isGroup,
    layout: {
      'text-field': ['number-format', COUNT, { locale: 'ko-KR' }],
      'text-font': FONT_BOLD,
      'text-size': ['step', COUNT, 14, 50, 15, 150, 17],
      'text-allow-overlap': true,
      'text-padding': 14, // 동그라미 밑에 깔릴 동네 이름을 숨긴다
    },
    paint: { 'text-color': token('--brand-700') },
  });
  map.addLayer(pinLayer(PIN, false));
  map.addSource(PIN_ON, { type: 'geojson', data: nothing });
  map.addLayer(pinLayer(PIN_ON, true, PIN_ON));
  selectStore(map, null);
}

/** 고른 식당의 핀을 키운다. store가 없으면 모두 되돌린다 */
export function selectStore(map, store) {
  map.setFilter(PIN, ['all', ['!', isGroup], ['!=', ['get', 'id'], String(store?.id ?? '')]]);
  map.getSource(PIN_ON).setData(toGeoJSON(store ? [store] : []));
}

/** 이름이 서로 겹쳐도 모두 보인다 (AI가 추천한 몇 곳만 남았을 때) */
export const showAllNames = (map, on) => map.setLayoutProperty(PIN, 'text-allow-overlap', on);


/** 길을 보는 동안 식당을 감춰 경로가 가려지지 않게 한다. 가려는 식당은 routeLayers.js가 그린다 */
export function hideStores(map, on) {
  for (const id of [PIN, PIN_ON, CLUSTER, `${CLUSTER}-shadow`, `${CLUSTER}-count`]) map.setLayoutProperty(id, 'visibility', on ? 'none' : 'visible');
}
