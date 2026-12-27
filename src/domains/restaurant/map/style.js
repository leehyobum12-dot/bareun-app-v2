// domains/restaurant/map/style.js — 지도 디자인. 색은 COLOR, 무엇을 언제 보여 줄지는 mapStyle
// 층(source-layer)과 k 값의 뜻은 tools/map/build.py

import { ALL_AREAS } from './areas';

// 바탕 지도는 식당 핀과 나트륨 신호(초록 · 노랑 · 빨강)가 먼저 보이도록 회색 위주로 낮춘다.
// MapLibre 스타일은 CSS 변수를 읽지 못해 지도 바탕색만은 여기에 둔다 (식당 핀 색은 tokens.css에서 읽는다)
export const COLOR = {
  land: '#F4F3F1', sea: '#CFDDE6',
  wood: '#DEE8D8', park: '#DAE7D3', grass: '#E5ECDF', farm: '#EEEFE9', sand: '#EFEBE1', pitch: '#D9E5D3',
  edu: '#EEEDF1', med: '#F3EDEC', biz: '#F0EEEA', res: '#F1F0ED', aero: '#E9EAED', runway: '#FFFFFF',
  road: '#FFFFFF', roadEdge: '#DDDAD5',
  main: '#FFFFFF', mainEdge: '#C9C4BD',
  sub: '#FFFFFF', subEdge: '#D3CFC9',
  path: '#CFC9C1', ferry: '#9DB5C6',
  building: '#E9E7E3', buildingEdge: '#DAD6D0',
  ink: '#3C4045', inkSoft: '#70757B', inkWater: '#557C95', inkGreen: '#5E7A5A', halo: '#FFFFFF',
  sign: '#6A7E96', poi: '#9CA1A7',
};

// 이름에 Bold가 있으면 MapLibre가 굵게 그린다. 글꼴은 fonts.css에서 불러온다
export const FONT = ['Map Regular'];
export const FONT_BOLD = ['Map Bold'];

const LOW_BUILDING = 5; // 높이를 모르는 건물(m)

const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, '
  + '<a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps Foundation</a>';

/** 확대할수록 굵어지는 값. byZoom(확대 단계, 값, 확대 단계, 값, …) */
const byZoom = (...stops) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];
const isKind = (...kinds) => ['match', ['get', 'k'], kinds, true, false];
const NAME = ['get', 'name'];

const layer = (id, type, sourceLayer, rest) => ({ id, type, source: 'base', 'source-layer': sourceLayer, ...rest });

/* ── 길: 등급마다 테두리를 먼저 모두 깔고 그 위에 길을 그려야 교차로가 이어져 보인다 ── */
const ROADS = [ // 작은 길부터
  { rank: 5, minzoom: 13, width: byZoom(13, .6, 16, 5, 19, 18), edge: byZoom(13, 1, 16, 6.4, 19, 20), color: COLOR.road, edgeColor: COLOR.roadEdge },
  { rank: 4, minzoom: 12, width: byZoom(12, .5, 14, 2.6, 16, 8, 19, 30), edge: byZoom(12, 1, 14, 3.8, 16, 9.6, 19, 32), color: COLOR.road, edgeColor: COLOR.roadEdge },
  { rank: 3, minzoom: 10, width: byZoom(10, .6, 13, 3, 16, 12, 19, 38), edge: byZoom(10, 1.2, 13, 4.4, 16, 13.8, 19, 40), color: COLOR.road, edgeColor: COLOR.roadEdge },
  { rank: 2, minzoom: 8, width: byZoom(8, .7, 11, 2, 13, 4.4, 16, 15, 19, 46), edge: byZoom(8, 1.3, 11, 3.1, 13, 6, 16, 17, 19, 48.5), color: COLOR.sub, edgeColor: COLOR.subEdge },
  { rank: 1, minzoom: 7, width: byZoom(7, .9, 11, 2.8, 13, 5.4, 16, 17, 19, 50), edge: byZoom(7, 1.6, 11, 4, 13, 7, 16, 19, 19, 52.5), color: COLOR.main, edgeColor: COLOR.mainEdge },
];
const roadLine = (id, { rank, minzoom }, color, width) => layer(id, 'line', 'road', {
  minzoom,
  filter: ['==', ['get', 'k'], rank],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': color, 'line-width': width },
});

/* ── 이름 ── */
const label = (id, sourceLayer, filter, { size, color, bold = false, minzoom, maxzoom = 24, layout, halo = 1.6 }) =>
  layer(id, 'symbol', sourceLayer, {
    filter,
    minzoom,
    maxzoom,
    layout: { 'text-field': NAME, 'text-font': bold ? FONT_BOLD : FONT, 'text-size': size, 'text-max-width': 8, 'text-padding': 6, ...layout },
    paint: { 'text-color': color, 'text-halo-color': COLOR.halo, 'text-halo-width': halo },
  });

const roadName = (id, filter, minzoom, size) => label(id, 'road', ['all', ['has', 'name'], filter], {
  size, minzoom, color: COLOR.inkSoft,
  layout: { 'symbol-placement': 'line', 'text-max-angle': 30, 'symbol-spacing': 300, 'text-padding': 4 },
});

const poiLayout = (icon) => ({
  'icon-image': `poi-${icon}`, 'icon-size': .5,
  'text-anchor': 'top', 'text-offset': [0, .85], 'text-optional': true, 'text-padding': 10,
  'symbol-sort-key': ['get', 'r'],
});
const poi = (kind, minzoom, color, size = 12) =>
  label(`poi-${kind}`, 'poi', isKind(kind), { size, color, minzoom, layout: poiLayout(kind) });

export function mapStyle() {
  return {
    version: 8,
    light: { anchor: 'viewport', color: '#fff', intensity: .22 }, // 입체 건물의 옆면이 너무 어두워 길이 묻히지 않게 한다
    sources: {
      // 자세한 지도가 없는 곳의 땅. 전국이 보일 때 쓰는 간단한 그림이다 (tools/map/korea.py)
      korea: { type: 'geojson', data: `${window.location.origin}/assets/map/korea-1.json` },
      base: {
        type: 'vector', tiles: ['store-map://{z}/{x}/{y}'], minzoom: 7, maxzoom: 14,
        bounds: ALL_AREAS, attribution: ATTRIBUTION,
      },
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': COLOR.sea } },
      { id: 'korea', type: 'fill', source: 'korea', filter: ['!', ['get', 'jeju']], paint: { 'fill-color': COLOR.land } },
      { id: 'korea-jeju', type: 'fill', source: 'korea', filter: ['get', 'jeju'], maxzoom: 7, paint: { 'fill-color': COLOR.land } }, // 여기부터는 자세한 지도가 있다
      { id: 'korea-edge', type: 'line', source: 'korea', maxzoom: 9, paint: { 'line-color': COLOR.roadEdge, 'line-width': 1 } },
      layer('cover', 'fill', 'cover', { paint: { 'fill-color': COLOR.sea } }), // 자세한 지도가 있는 곳에서는 위의 간단한 그림을 가린다
      layer('shore', 'line', 'land', {
        filter: ['!', ['has', 'cut']], // 자료의 끝에서 잘린 땅은 바닷가 선이 따로 들어 있다
        maxzoom: 13,
        paint: { 'line-color': '#fff', 'line-opacity': .45, 'line-width': byZoom(7, 3, 12, 14), 'line-blur': byZoom(7, 3, 12, 12) },
      }),
      layer('land', 'fill', 'land', { filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': COLOR.land } }),
      layer('green', 'fill', 'green', {
        paint: {
          'fill-antialias': false,
          'fill-color': ['match', ['get', 'k'],
            ...['wood', 'park', 'grass', 'farm', 'sand', 'pitch', 'edu', 'med', 'biz', 'res', 'aero'].flatMap((k) => [k, COLOR[k]]),
            COLOR.land],
        },
      }),
      layer('water', 'fill', 'water', { paint: { 'fill-color': COLOR.sea } }),
      layer('river', 'line', 'river', { paint: { 'line-color': COLOR.sea, 'line-width': byZoom(11, .6, 14, 1.8, 18, 8) } }),
      layer('ferry', 'line', 'ferry', { paint: { 'line-color': COLOR.ferry, 'line-width': 1.2, 'line-dasharray': [4, 3] } }),
      layer('apron', 'fill', 'aero', { filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': COLOR.runway } }),
      layer('runway', 'line', 'aero', {
        filter: ['==', ['geometry-type'], 'LineString'],
        paint: {
          'line-color': COLOR.runway,
          'line-width': ['interpolate', ['exponential', 2], ['zoom'],
            10, ['match', ['get', 'k'], 'runway', 2, .4],
            17, ['match', ['get', 'k'], 'runway', 90, 28]],
        },
      }),
      layer('path', 'line', 'road', {
        minzoom: 14.5,
        filter: ['==', ['get', 'k'], 6],
        paint: { 'line-color': COLOR.path, 'line-width': byZoom(14, .7, 18, 3), 'line-dasharray': [2.5, 1.5] },
      }),
      ...ROADS.map((r) => roadLine(`road-edge-${r.rank}`, r, r.edgeColor, r.edge)),
      ...ROADS.map((r) => roadLine(`road-${r.rank}`, r, r.color, r.width)),
      layer('building', 'fill', 'bld', {
        minzoom: 14.5,
        paint: {
          'fill-color': COLOR.building,
          'fill-outline-color': COLOR.buildingEdge,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.3, 1],
        },
      }),
      // 입체 건물. 켜고 끄는 것은 buildings.js. 자료에 높이가 없는 건물은 한두 층 높이로 낮게 세운다
      layer('building-3d', 'fill-extrusion', 'bld', {
        minzoom: 15,
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'h'], LOW_BUILDING], LOW_BUILDING, COLOR.building, 60, COLOR.buildingEdge],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15.2, 0, 16, ['coalesce', ['get', 'h'], LOW_BUILDING]],
          'fill-extrusion-opacity': .9,
        },
      }),

      // 자리가 모자라면 아래쪽(뒤에 적은 것)의 이름이 먼저 남는다
      roadName('road-name', ['<=', ['get', 'k'], 3], 12.5, byZoom(12, 11, 18, 15)),
      roadName('alley-name', isKind(4, 5), 15.5, byZoom(15, 11, 18, 14)),
      layer('road-number', 'symbol', 'road', {
        minzoom: 9.5,
        filter: ['has', 'ref'],
        layout: {
          'symbol-placement': 'line', 'symbol-spacing': 420,
          'text-field': ['get', 'ref'], 'text-font': FONT_BOLD, 'text-size': 11, 'text-padding': 30,
          'icon-image': 'road-sign', 'icon-text-fit': 'both', 'icon-text-fit-padding': [2, 6, 2, 6],
          'text-rotation-alignment': 'viewport', 'icon-rotation-alignment': 'viewport',
        },
        paint: { 'text-color': '#fff' },
      }),
      poi('civic', 15, COLOR.inkSoft),
      poi('sight', 12.5, COLOR.inkGreen),
      poi('golf', 13, COLOR.inkGreen),
      poi('school', 14.5, COLOR.inkSoft),
      poi('hospital', 13.5, COLOR.inkSoft),
      poi('park', 12.5, COLOR.inkGreen),
      poi('beach', 11, COLOR.inkWater),
      poi('peak', 11, COLOR.inkGreen),
      label('island', 'poi', isKind('island'), { size: 13, color: COLOR.ink, bold: true, minzoom: 10 }),
      label('ri', 'place', isKind('ri'), { size: byZoom(12, 12, 16, 15), color: COLOR.inkSoft, minzoom: 12 }),
      label('dong', 'place', isKind('dong'), { size: byZoom(11, 12, 15, 17), color: COLOR.ink, bold: true, minzoom: 11.3, maxzoom: 16 }),
      label('emd', 'place', isKind('emd'), { size: byZoom(9, 12, 14, 18), color: COLOR.ink, bold: true, minzoom: 9.3, maxzoom: 15 }),
      poi('airport', 9.5, COLOR.inkSoft, 13),
      label('landmark', 'poi', ['all', isKind('peak'), ['==', ['get', 'r'], 0]], {
        size: 13, color: COLOR.inkGreen, bold: true, minzoom: 9, maxzoom: 11, layout: poiLayout('peak'),
      }),
      label('si', 'place', isKind('si'), { size: byZoom(7, 14, 11, 21), color: COLOR.ink, bold: true, halo: 2.2, minzoom: 7, maxzoom: 12.5 }),
    ],
  };
}
