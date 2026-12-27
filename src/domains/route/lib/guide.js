// domains/route/lib/guide.js — 찾은 경로를 '어디에서 어떻게 도는지'로 바꾼다
import { CAR_BACK, CAR_FORWARD, endOf, FOOT, metersBetween, nodeAt, ROUNDABOUT } from './graph.js';
import { directedLine, turnBetween } from './search.js';

const LOOK = 15;       // 도는 방향은 갈림길 앞뒤 이만큼(m)의 모양으로 정한다
const STRAIGHT = 35;   // 이만큼(도)까지는 그대로 가는 것으로 본다
const SHARP = 135;
const JOINED = 22;     // 이 안에서 이어 도는 것은 한 번에 도는 것으로 본다 (중앙선이 있는 큰길)
const NEAR_TURN = 45;  // 도는 곳에서 이만큼 가까운 건물을 알려 준다
const NEAR_STORE = 150;
const LONG_ROAD = 1500; // 돌지 않고 길 이름만 바뀔 때는 그 길로 이만큼 넘게 가면 알려 준다

const angle = ([x0, y0], [x1, y1]) => Math.atan2(y1 - y0, (x1 - x0) * Math.cos((y0 * Math.PI) / 180));

/** 선을 따라 처음부터 distance(m)만큼 간 자리 */
function pointAlong(line, distance) {
  let passed = 0;
  for (let i = 1; i < line.length; i++) {
    const span = metersBetween(line[i - 1], line[i]);
    if (passed + span >= distance && span) {
      const t = (distance - passed) / span;
      return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
    }
    passed += span;
  }
  return line.at(-1);
}

function sightNear(graph, point, limit) {
  let best = null;
  graph.sights.forEach((name, i) => {
    const at = [graph.sightX[i] * graph.unit, graph.sightY[i] * graph.unit];
    if (Math.abs(at[1] - point[1]) > limit / 100000) return;
    const distance = metersBetween(at, point);
    const score = distance + graph.sightRank[i] * 15; // 학교나 병원처럼 알아보기 쉬운 곳을 먼저
    if (distance <= limit && score < (best?.score ?? Infinity)) best = { name, at, distance, score };
  });
  return best?.name ?? null;
}

/** 가게 가까이의 눈에 띄는 건물 [{ name, at, meters }]. 가까운 순 */
export function sightsAround(graph, point, storeName = '', limit = 3) {
  const names = new Set();
  return graph.sights
    .map((name, i) => ({ name, rank: graph.sightRank[i], at: [graph.sightX[i] * graph.unit, graph.sightY[i] * graph.unit] }))
    .map((s) => ({ ...s, meters: metersBetween(s.at, point) }))
    .filter((s) => s.meters <= NEAR_STORE && s.name !== storeName)
    .sort((a, b) => a.meters + a.rank * 15 - b.meters - b.rank * 15)
    .filter((s) => !names.has(s.name) && names.add(s.name))
    .slice(0, limit)
    .sort((a, b) => a.meters - b.meters)
    .map(({ name, at, meters }) => ({ name, at, meters }));
}

const kindOf = (turn) => {
  const size = Math.abs(turn);
  if (size > 160) return 'u-turn';
  const side = turn > 0 ? 'left' : 'right';
  return size > SHARP ? `sharp-${side}` : size < 55 ? `slight-${side}` : side;
};

/**
 * 안내 [{ type, road, sight, at, meters }]. meters는 이 안내 뒤로 다음 안내까지 가는 거리
 * type: start | straight(길 이름이 바뀜) | left | right | slight-left | slight-right | sharp-left | sharp-right | u-turn | roundabout(exit) | arrive(side)
 */
export function guide(graph, route) {
  const { edges, cuts, mode } = route;
  const car = mode === 'car';
  const allowed = car ? (d) => graph.bits[d >> 1] & (d & 1 ? CAR_BACK : CAR_FORWARD) : (d) => graph.bits[d >> 1] & FOOT;
  const roadOf = (d) => graph.names[graph.name[d >> 1] - 1] ?? null;
  const circle = (d) => car && graph.bits[d >> 1] & ROUNDABOUT;
  const lengthOf = (d, i) => {
    const [skipped, reached] = cuts;
    if (edges.length === 1) return reached - skipped;
    return i === 0 ? graph.length[d >> 1] - skipped : i === edges.length - 1 ? reached : graph.length[d >> 1];
  };
  const steps = [{ type: 'start', road: roadOf(edges[0]), at: route.line[0], meters: 0 }];
  let lastRoad = roadOf(edges[0]);
  /** i번째 변부터 같은 이름의 길로 이어서 가는 거리 */
  const roadAhead = (i) => {
    let meters = 0;
    for (const road = roadOf(edges[i]); i < edges.length && roadOf(edges[i]) === road; i++) meters += lengthOf(edges[i], i);
    return meters;
  };
  let ring = null; // 회전교차로에 들어가 있는 동안 { exit, at }

  edges.forEach((d, i) => {
    steps.at(-1).meters += lengthOf(d, i);
    const next = edges[i + 1];
    if (next === undefined) return;
    const n = endOf(graph, d);
    const others = [];
    for (let j = graph.first[n]; j < graph.first[n + 1]; j++) {
      const o = graph.out[j];
      if (o !== next && o !== (d ^ 1) && allowed(o)) others.push(o);
    }
    const at = nodeAt(graph, n);
    if (circle(next) && !circle(d)) {
      ring = { type: 'roundabout', exit: 0, at, meters: 0, road: null };
      steps.push(ring);
      return;
    }
    if (ring) {
      if (others.some((o) => !circle(o)) || !circle(next)) ring.exit++;
      if (!circle(next)) { ring.road = roadOf(next); lastRoad = ring.road ?? lastRoad; ring = null; }
      return;
    }
    if (next === (d ^ 1)) {
      steps.push({ type: 'u-turn', angle: 180, road: roadOf(next), at, meters: 0 });
      return;
    }
    const go = directedLine(graph, next);
    const from = pointAlong(directedLine(graph, d ^ 1), LOOK);
    const turn = turnBetween(angle(from, at), angle(at, pointAlong(go, LOOK)));
    if (!others.length || Math.abs(turn) <= STRAIGHT) { // 그대로 가거나, 갈림길 없이 길이 굽은 것이다
      const road = roadOf(next);
      if (car && road && road !== lastRoad && roadAhead(i + 1) >= LONG_ROAD) steps.push({ type: 'straight', road, at, meters: 0 });
      if (road) lastRoad = road;
      return;
    }
    steps.push({ type: kindOf(turn), angle: turn, road: roadOf(next), at, meters: 0 });
    lastRoad = roadOf(next) ?? lastRoad;
  });

  const joined = [];
  for (const step of steps) {
    const last = joined.at(-1);
    if (last?.angle !== undefined && step.angle !== undefined && last.meters < JOINED) {
      const turn = last.angle + step.angle;
      const before = joined.at(-2);
      if (Math.abs(turn) <= STRAIGHT) { // 살짝 옆으로 옮겼을 뿐이다
        joined.pop();
        before.meters += last.meters + step.meters;
      } else {
        Object.assign(last, { angle: turn, type: kindOf(turn), road: step.road ?? last.road, meters: last.meters + step.meters });
      }
    } else joined.push({ ...step });
  }
  for (const step of joined) if (step.type !== 'start') step.sight = sightNear(graph, step.at, NEAR_TURN);

  // 가게가 길의 어느 쪽에 있는지. 길에 바로 붙어 있으면 말하지 않는다
  const end = route.line.at(-1);
  const before = route.line.findLast((p) => metersBetween(p, end) > 3) ?? route.line[0];
  const off = metersBetween(end, route.goal);
  const side = off > 6 ? turnBetween(angle(before, end), angle(end, route.goal)) : 0;
  joined.push({ type: 'arrive', side: off > 6 && Math.abs(side) > 30 && Math.abs(side) < 150 ? (side > 0 ? 'left' : 'right') : null, at: end, meters: 0 });
  return joined;
}
