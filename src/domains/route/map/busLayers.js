// domains/route/map/busLayers.js — 지도 위 정류장과 움직이는 버스
import { FONT_BOLD } from '@/domains/restaurant/map/style';
import { token } from '@/domains/restaurant/map/tokens';
import { between } from '../lib/bus';
import { localName } from '../lib/format';

const STOPS = 'bus-stops';
const BUSES = 'bus-moving';
const GLIDE = 3000; // 새 자리까지 미끄러지는 시간(ms)

const point = (at, properties) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: [at.lng, at.lat] } });
const collect = (features) => ({ type: 'FeatureCollection', features });

function addLayers(map) {
  const ink = token('--ink-900');
  const white = token('--surface');
  const text = (more) => ({ 'text-font': FONT_BOLD, 'text-size': 13, 'text-max-width': 8, ...more });
  map.addSource(STOPS, { type: 'geojson', data: collect([]) });
  map.addSource(BUSES, { type: 'geojson', data: collect([]) });
  map.addLayer({
    id: `${STOPS}-dot`, type: 'circle', source: STOPS,
    paint: { 'circle-radius': ['case', ['get', 'on'], 8, 5], 'circle-color': white, 'circle-stroke-color': ink, 'circle-stroke-width': 3 },
  });
  map.addLayer({
    // 고른 정류장이 아니면 가까이 봐야 이름이 나온다. 식당 이름을 가리지 않게
    id: `${STOPS}-name`, type: 'symbol', source: STOPS, minzoom: 14,
    layout: text({ 'text-field': ['step', ['zoom'], ['case', ['get', 'on'], ['get', 'name'], ''], 16, ['get', 'name']], 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': .9, 'text-justify': 'auto', 'symbol-sort-key': ['case', ['get', 'on'], 0, 1] }),
    paint: { 'text-color': ink, 'text-halo-color': white, 'text-halo-width': 2 },
  });
  map.addLayer({
    id: `${BUSES}-dot`, type: 'circle', source: BUSES,
    paint: { 'circle-radius': 17, 'circle-color': ink, 'circle-stroke-color': white, 'circle-stroke-width': 2.5 },
  });
  map.addLayer({
    id: `${BUSES}-number`, type: 'symbol', source: BUSES,
    layout: text({ 'text-field': ['get', 'number'], 'text-size': 12, 'text-max-width': 4, 'text-allow-overlap': true, 'text-ignore-placement': true }),
    paint: { 'text-color': white },
  });
}

/** 정류장. bus가 없으면 지운다 */
export function showStops(map, bus) {
  if (!map.getSource(STOPS)) {
    if (!bus) return;
    addLayers(map);
  }
  map.getSource(STOPS).setData(collect(bus ? bus.stops.map((s) => point(s, { name: localName(s.name), on: s === bus.stop })) : []));
}

/** 버스를 before 자리에서 after 자리로 옮긴다. 멈추는 함수를 돌려준다 */
export function moveBuses(map, before, after, number) {
  const source = map.getSource(BUSES);
  if (!source) return () => {};
  const draw = (share) => source.setData(collect(between(before, after, share).map((bus) => point(bus, { number }))));
  if (!before.length || !after.length || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    draw(1);
    return () => {};
  }
  const began = performance.now();
  let frame = requestAnimationFrame(function step(now) {
    const share = Math.min(1, Math.max(0, now - began) / GLIDE);
    draw(share);
    if (share < 1) frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}
