// domains/route/map/routeLayers.js — 지도 위 길찾기 표시: 경로 선, 꺾는 곳, 가게 근처 건물 이름
import { FONT_BOLD } from '@/domains/restaurant/map/style';
import { pinLayer, toGeoJSON } from '@/domains/restaurant/map/storeLayers';
import { token } from '@/domains/restaurant/map/tokens';
import { localName } from '../lib/format';

const LINE = 'route-line';
const POINTS = 'route-points';
const GOAL = 'route-goal';
const UNDER_NAMES = 'road-name'; // 길 이름과 식당 핀은 경로 선 위에 보인다 (style.js의 층 이름)

const feature = (type, coordinates, properties = {}) => ({ type: 'Feature', properties, geometry: { type, coordinates } });
const collect = (features) => ({ type: 'FeatureCollection', features });

function addLayers(map) {
  const brand = token('--brand-600');
  const white = token('--surface');
  const round = { 'line-cap': 'round', 'line-join': 'round' };
  const width = (more) => ['interpolate', ['linear'], ['zoom'], 9, 4 + more, 14, 6 + more, 18, 10 + more];
  const only = (kind) => ['==', ['get', 'kind'], kind];
  map.addSource(LINE, { type: 'geojson', data: collect([]) });
  map.addSource(POINTS, { type: 'geojson', data: collect([]) });
  map.addLayer({ id: `${LINE}-tail`, type: 'line', source: LINE, filter: only('tail'), paint: { 'line-color': token('--ink-900'), 'line-width': 3, 'line-dasharray': [1, 1.5] } }, UNDER_NAMES);
  map.addLayer({ id: `${LINE}-edge`, type: 'line', source: LINE, filter: ['!', only('tail')], layout: round, paint: { 'line-color': white, 'line-width': width(4) } }, UNDER_NAMES);
  map.addLayer({ id: `${LINE}-car`, type: 'line', source: LINE, filter: only('car'), layout: round, paint: { 'line-color': brand, 'line-width': width(0) } }, UNDER_NAMES);
  map.addLayer({ id: `${LINE}-walk`, type: 'line', source: LINE, filter: only('walk'), layout: round, paint: { 'line-color': brand, 'line-width': width(0), 'line-dasharray': [0, 1.6] } }, UNDER_NAMES);
  map.addLayer({
    id: `${POINTS}-turn`, type: 'circle', source: POINTS, filter: only('turn'), minzoom: 12,
    paint: { 'circle-radius': 5, 'circle-color': white, 'circle-stroke-color': brand, 'circle-stroke-width': 2.5 },
  }, UNDER_NAMES);
  map.addLayer({
    id: `${POINTS}-dot`, type: 'circle', source: POINTS, filter: only('sight'), minzoom: 14,
    paint: { 'circle-radius': 4, 'circle-color': token('--ink-900'), 'circle-stroke-color': white, 'circle-stroke-width': 2 },
  });
  map.addLayer({
    id: `${POINTS}-sight`, type: 'symbol', source: POINTS, filter: only('sight'), minzoom: 14,
    layout: {
      'text-field': ['get', 'name'], 'text-font': FONT_BOLD, 'text-size': 13, 'text-max-width': 8,
      'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': .7, 'text-justify': 'auto', // 이름끼리 겹치지 않는 쪽에 적는다
    },
    paint: { 'text-color': token('--ink-900'), 'text-halo-color': white, 'text-halo-width': 2 },
  });
  map.addSource(GOAL, { type: 'geojson', data: collect([]) });
  map.addLayer(pinLayer(GOAL, true, GOAL));
}

/** route: { store, line, mode, start, goal, steps, sights }. 없으면 지운다 */
export function showRoute(map, route) {
  if (!map.getSource(LINE)) {
    if (!route) return;
    addLayers(map);
  }
  map.getSource(GOAL).setData(route ? toGeoJSON([route.store]) : collect([]));
  const line = route?.line;
  map.getSource(LINE).setData(collect(line ? [
    feature('LineString', line, { kind: route.mode }),
    // 길에서 떨어진 출발지와 가게까지는 점선으로 잇는다
    feature('LineString', [route.start, line[0]], { kind: 'tail' }),
    feature('LineString', [line.at(-1), route.goal], { kind: 'tail' }),
  ] : []));
  map.getSource(POINTS).setData(collect(route ? [
    ...route.steps.filter((s) => s.type !== 'start' && s.type !== 'arrive').map((s) => feature('Point', s.at, { kind: 'turn' })),
    ...route.sights.map((s) => feature('Point', s.at, { kind: 'sight', name: localName(s.name) })),
  ] : []));
}
