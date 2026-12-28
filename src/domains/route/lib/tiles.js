// domains/route/lib/tiles.js — 전국 길 자료에서 필요한 칸만 골라 하나로 잇는다. 파일은 tools/map/roads.py가 만든다
// 칸: 0단계 0.2도, 길이 많은 도시는 1단계 0.1도, 2단계 0.05도. 큰길만 담은 main 칸은 1도
import { buildGraph, METERS, metersBetween } from './graph.js';
import { findEnds, findRoute } from './search.js';

const NEAR = 15_000;     // 이보다 가까우면(m) 사이의 모든 길을 받는다. 더 멀면 양 끝만 모든 길, 사이는 큰길만
const WALK_MOST = 15_000; // 이보다 먼 곳은 걷는 길을 찾지 않는다
const LONG = 80_000;     // 이보다 멀면 큰길 가운데 작은 것(5등급)은 뺀다. 휴대폰에서 계산이 오래 걸린다
const SMALL = 5;

/** 이 점들을 모두 담고 사방으로 margin(m)만큼 넓힌 범위 [서, 남, 동, 북] */
function boxAround(points, margin) {
  const lngs = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  const up = margin / METERS;
  const side = up / Math.cos((lats[0] * Math.PI) / 180);
  return [Math.min(...lngs) - side, Math.min(...lats) - up, Math.max(...lngs) + side, Math.max(...lats) + up];
}

/** 파일 이름(단계-경도 칸-위도 칸)이 가리키는 범위와 겹치는지 */
function touches(file, [west, south, east, north]) {
  const [level, x, y] = file.split('-');
  const size = level === 'main' ? 1 : 0.2 / 2 ** level;
  return x * size <= east && (+x + 1) * size >= west && y * size <= north && (+y + 1) * size >= south;
}

/** 받아야 할 파일들 { near: 모든 길이 든 칸, main: 큰길 칸 }. wide: 처음 고른 칸 안에서 길을 찾지 못해 넓게 다시 찾는지 */
export function filesFor({ tiles, main }, start, goal, wide = false) {
  const far = metersBetween(start, goal);
  const within = (list, points, margin) => list.filter((file) => touches(file, boxAround(points, margin)));
  if (far < NEAR) return { near: within(tiles, [start, goal], Math.max(1500, far * .25) * (wide ? 4 : 1)), main: [] };
  const ends = [start, goal].flatMap((end) => within(tiles, [end], wide ? 12_000 : 5000));
  return { near: [...new Set(ends)], main: within(main, [start, goal], Math.max(10_000, far * .15) * (wide ? 2 : 1)) };
}

/** 가게 근처 건물만 볼 때 받을 파일 */
export const filesAt = ({ tiles }, point) => tiles.filter((file) => touches(file, boxAround([point], 200)));

/** 여러 칸(unpack한 것)을 하나로 잇는다. 두 칸에 함께 있는 연결점과 변은 하나로 합친다. skip: 뺄 길의 등급 */
export function join(parts, skip) {
  const nodes = new Map(); // 전국 번호 → 이 안에서의 번호
  const edges = new Map();
  const names = [];
  const sights = [];
  const plans = parts.map((part) => {
    const at = new Uint32Array(part.nodeId.length);
    const fresh = []; // 처음 나온 연결점 [칸 안의 순번, x, y]
    let id = 0;
    let x = 0;
    let y = 0;
    for (let i = 0; i < at.length; i++) {
      id += part.nodeId[i];
      x += part.nodeX[i];
      y += part.nodeY[i];
      let n = nodes.get(id);
      if (n === undefined) {
        n = nodes.size;
        nodes.set(id, n);
        fresh.push(i, x, y);
      }
      at[i] = n;
    }
    const taken = [];
    let edge = 0;
    for (let i = 0; i < part.edgeId.length; i++) {
      edge += part.edgeId[i];
      if (edges.has(edge) || (skip && part.main && part.kind[i] === skip)) continue;
      edges.set(edge, edges.size);
      taken.push(i);
    }
    const nameFrom = names.length;
    for (const name of part.names) names.push(name);
    for (const sight of part.sights) sights.push(sight);
    return { part, at, fresh, taken, nameFrom };
  });

  const count = edges.size;
  const data = {
    unit: parts[0]?.unit, names, sights,
    nodeX: new Int32Array(nodes.size), nodeY: new Int32Array(nodes.size), carPart: new Uint16Array(nodes.size), footPart: new Uint16Array(nodes.size),
    from: new Uint32Array(count), to: new Uint32Array(count), name: new Uint32Array(count), bends: new Uint16Array(count),
    kind: new Uint8Array(count), bits: new Uint8Array(count), speed: new Uint8Array(count),
    sightX: parts.flatMap((p) => [...p.sightX]), sightY: parts.flatMap((p) => [...p.sightY]), sightRank: parts.flatMap((p) => [...p.sightRank]),
    shape: new Int32Array(plans.reduce((sum, { part, taken }) => sum + taken.reduce((s, i) => s + part.bends[i] * 2, 0), 0)),
    ban: [],
  };
  let e = 0;
  let bend = 0;
  for (const { part, at, fresh, taken, nameFrom } of plans) {
    for (let j = 0; j < fresh.length; j += 3) {
      const n = at[fresh[j]];
      data.nodeX[n] = fresh[j + 1];
      data.nodeY[n] = fresh[j + 2];
      data.carPart[n] = part.carPart[fresh[j]];
      data.footPart[n] = part.footPart[fresh[j]];
    }
    let next = 0;
    let passed = 0; // 이 칸의 shape에서 지나온 자리
    for (const i of taken) {
      for (; next < i; next++) passed += part.bends[next] * 2;
      data.from[e] = at[part.from[i]];
      data.to[e] = at[part.to[i]];
      data.name[e] = part.name[i] && part.name[i] + nameFrom;
      for (const key of ['bends', 'kind', 'bits', 'speed']) data[key][e] = part[key][i];
      const size = part.bends[i] * 2;
      data.shape.set(part.shape.subarray(passed, passed + size), bend);
      bend += size;
      e++;
    }
    // 회전 금지는 두 변을 모두 받았을 때만 쓴다. 같은 것이 두 칸에 있어도 해롭지 않다
    for (let i = 0; i < part.ban.length; i += 2) {
      const come = edges.get(part.ban[i] >>> 1);
      const go = edges.get(part.ban[i + 1] >>> 1);
      if (come !== undefined && go !== undefined) data.ban.push(come * 2 + (part.ban[i] & 1), go * 2 + (part.ban[i + 1] & 1));
    }
  }
  return buildGraph(data);
}

/**
 * 자동차와 걷는 길 { graph, car, walk }. load(파일 이름들, 뺄 등급)는 이은 자료를 돌려준다
 * 받은 칸 안에서 길이 끊기면 한 번만 넓게 다시 찾는다
 */
export async function findRoutes(index, load, start, goal) {
  const far = metersBetween(start, goal);
  const search = async (wide) => {
    const { near, main } = filesFor(index, start, goal, wide);
    const walkFar = far > WALK_MOST ? { error: 'walk-far' } : null;
    if (main.length && !wide) { // 섬처럼 이어지지 않은 곳이면 큰길을 받기 전에 알 수 있다
      const graph = await load(near);
      const { error } = findEnds(graph, start, goal, 'car');
      if (error) return { graph, car: { error }, walk: walkFar ?? { error } };
    }
    const graph = await load([...near, ...main], far > LONG && !wide ? SMALL : undefined);
    return { graph, car: findRoute(graph, start, goal, 'car'), walk: walkFar ?? findRoute(graph, start, goal, 'walk') };
  };
  const found = await search(false);
  return found.car.short || found.walk.short ? search(true) : found;
}

/** 가까운 두 곳 사이의 걷는 길만 (정류장에서 가게까지) */
export async function findWalk(index, load, start, goal) {
  const search = async (wide) => findRoute(await load(filesFor(index, start, goal, wide).near), start, goal, 'walk');
  const walk = await search(false);
  return walk.short ? search(true) : walk;
}
