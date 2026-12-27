// domains/route/lib/graph.js — 길 파일(tools/map/roads.py가 만든다)을 길찾기에 쓰는 모양으로 편다
// 좌표는 모두 [경도, 위도]. 방향까지 정한 변의 번호 = 변 번호 * 2 + (거꾸로 가면 1)
import { gunzipSync } from 'fflate';

export const CAR_FORWARD = 1;
export const CAR_BACK = 2;
export const FOOT = 4;
export const ROUNDABOUT = 8;

const TYPES = { u1: Uint8Array, u2: Uint16Array, u4: Uint32Array, i1: Int8Array, i2: Int16Array, i4: Int32Array };
const CELL = 0.004; // 가까운 길을 찾을 때 쓰는 칸의 크기(도, 약 400m)
export const METERS = 111195; // 위도 1도의 길이

const cellKey = (x, y) => x * 100000 + y;

/** 길 파일 하나(압축된 채)를 숫자 배열로 편다. 여러 개를 잇는 것은 tiles.js */
export function unpack(packed) {
  const bytes = gunzipSync(packed);
  // 숫자 배열은 4바이트 자리에서 시작해야 읽을 수 있다
  const buffer = bytes.byteOffset % 4 ? bytes.slice().buffer : bytes.buffer;
  let at = bytes.byteOffset % 4 ? 0 : bytes.byteOffset;
  const headLength = new DataView(buffer).getUint32(at, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, at + 4, headLength)));
  at += 4 + headLength;
  const data = {};
  for (const [key, type, length] of head.arrays) {
    data[key] = new TYPES[type](buffer, at, length);
    at += data[key].byteLength;
  }
  return { ...data, unit: head.unit, names: head.names, sights: head.sights };
}

/** 연결된 길과 길이, 칸을 미리 계산해 둔다 */
export function buildGraph(data) {
  const { from, to, nodeX, bends, unit, ban } = data;
  const edges = from.length;
  const nodes = nodeX.length;

  const bendStart = new Uint32Array(edges + 1);
  for (let e = 0; e < edges; e++) bendStart[e + 1] = bendStart[e] + bends[e] * 2;

  // 연결점마다 나가는 변
  const first = new Uint32Array(nodes + 1);
  for (let e = 0; e < edges; e++) { first[from[e] + 1]++; first[to[e] + 1]++; }
  for (let n = 0; n < nodes; n++) first[n + 1] += first[n];
  const next = first.slice();
  const out = new Uint32Array(edges * 2);
  for (let e = 0; e < edges; e++) { out[next[from[e]]++] = e * 2; out[next[to[e]]++] = e * 2 + 1; }

  const graph = { ...data, bendStart, first, out, length: new Float32Array(edges), cells: new Map(), banned: new Map() };
  for (let i = 0; i < ban.length; i += 2) graph.banned.set(ban[i], [...(graph.banned.get(ban[i]) ?? []), ban[i + 1]]);

  for (let e = 0; e < edges; e++) {
    const line = edgeLine(graph, e);
    let length = 0;
    const cells = new Set();
    for (let i = 1; i < line.length; i++) {
      const [x0, y0] = line[i - 1];
      const [x1, y1] = line[i];
      length += metersBetween(line[i - 1], line[i]);
      for (let cx = Math.floor(Math.min(x0, x1) / CELL); cx <= Math.floor(Math.max(x0, x1) / CELL); cx++) {
        for (let cy = Math.floor(Math.min(y0, y1) / CELL); cy <= Math.floor(Math.max(y0, y1) / CELL); cy++) cells.add(cellKey(cx, cy));
      }
    }
    graph.length[e] = length;
    for (const key of cells) {
      const list = graph.cells.get(key);
      if (list) list.push(e); else graph.cells.set(key, [e]);
    }
  }
  graph.unit = unit;
  return graph;
}

export const nodeAt = ({ nodeX, nodeY, unit }, n) => [nodeX[n] * unit, nodeY[n] * unit];

/** 변의 모양 [[경도, 위도], …]. 적힌 방향 그대로 */
export function edgeLine(graph, e) {
  const { from, to, bendStart, shape, nodeX, nodeY, unit } = graph;
  let x = nodeX[from[e]];
  let y = nodeY[from[e]];
  const line = [[x * unit, y * unit]];
  for (let i = bendStart[e]; i < bendStart[e + 1]; i += 2) {
    x += shape[i];
    y += shape[i + 1];
    line.push([x * unit, y * unit]);
  }
  line.push(nodeAt(graph, to[e]));
  return line;
}

export const endOf = ({ from, to }, directed) => (directed & 1 ? from[directed >> 1] : to[directed >> 1]);

/** 가까운 두 곳 사이의 거리(m). 짧은 거리만 재므로 평면으로 셈한다 */
export function metersBetween([x0, y0], [x1, y1]) {
  const dx = (x1 - x0) * Math.cos(((y0 + y1) * Math.PI) / 360);
  return Math.hypot(dx, y1 - y0) * METERS;
}

/** 점에서 선까지 가장 가까운 곳 { distance, point, along(처음부터 잰 m), total } */
export function nearestOnLine(line, [x, y]) {
  const narrow = Math.cos((y * Math.PI) / 180);
  let best = { distance: Infinity, point: line[0], along: 0 };
  let passed = 0;
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1];
    const [x1, y1] = line[i];
    const dx = (x1 - x0) * narrow;
    const dy = y1 - y0;
    const size = dx * dx + dy * dy;
    const t = size ? Math.min(1, Math.max(0, ((x - x0) * narrow * dx + (y - y0) * dy) / size)) : 0;
    const point = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    const distance = metersBetween(point, [x, y]);
    const span = metersBetween(line[i - 1], line[i]);
    if (distance < best.distance) best = { distance, point, along: passed + span * t };
    passed += span;
  }
  return { ...best, total: passed };
}

/** 이 자리에서 쓸 수 있는 가장 가까운 길. usable(변 번호)로 고른다. 없으면 null */
export function nearestEdge(graph, point, usable, limit) {
  const cx = Math.floor(point[0] / CELL);
  const cy = Math.floor(point[1] / CELL);
  const reach = Math.ceil(limit / (CELL * METERS * Math.cos((point[1] * Math.PI) / 180)));
  const seen = new Set();
  let best = null;
  for (let ring = 0; ring <= reach; ring++) {
    // 한 칸 더 바깥에 있는 길은 적어도 (ring - 1)칸만큼 멀다
    if (best && best.distance < (ring - 1) * CELL * METERS * 0.8) break;
    for (let x = cx - ring; x <= cx + ring; x++) {
      for (let y = cy - ring; y <= cy + ring; y++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== ring) continue;
        for (const e of graph.cells.get(cellKey(x, y)) ?? []) {
          if (seen.has(e) || !usable(e)) continue;
          seen.add(e);
          const found = nearestOnLine(edgeLine(graph, e), point);
          if (found.distance <= limit && found.distance < (best?.distance ?? Infinity)) best = { edge: e, ...found };
        }
      }
    }
  }
  return best;
}
