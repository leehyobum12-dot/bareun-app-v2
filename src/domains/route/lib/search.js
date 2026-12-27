// domains/route/lib/search.js — 길찾기 계산. 이 기기 안에서만 하고 위치를 밖으로 보내지 않는다
import { CAR_BACK, CAR_FORWARD, edgeLine, endOf, FOOT, METERS, metersBetween, nearestEdge, nodeAt } from './graph.js';

const WALK_SPEED = 4 / 3.6; // 걷는 빠르기(m/s). 시속 4km
const STEPS = 14;           // 계단 (tools/map/roads.py의 KINDS)
const MAX_OFF_ROAD = 1000;  // 길에서 이보다 멀면(m) 출발하거나 도착할 수 없다
const SAME_ISLAND = 300;    // 바로 앞의 끊긴 길 대신 이만큼 더 떨어진 이어진 길을 쓴다
const LEFT_TURN = 12;       // 좌회전하며 기다리는 시간(초). 조금 빠르다고 골목으로 자꾸 꺾지 않게 넉넉히 둔다
const RIGHT_TURN = 6;
const CROSSING = 7;         // 큰길이 만나는 곳을 지날 때 신호를 기다리는 평균 시간(초)
const SAME_CROSSING = 60;   // 넓은 사거리는 연결점이 여럿이다. 이만큼(m) 안에서는 신호를 한 번만 기다린다
const SHARP_TURN = 30;      // 되돌아가듯 꺾는 데 걸리는 시간(초)
const BIG_ROAD = 5;         // 이 등급까지를 큰길로 본다
const DEAD_END = 40;        // 막다른 곳에서 차를 돌리는 시간(초)

/** 배열 두 개로 만든 작은 우선순위 줄. 값이 가장 작은 것부터 꺼낸다 */
class Queue {
  keys = [];
  items = [];
  get size() { return this.items.length; }
  push(item, key) {
    let i = this.items.length;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (this.keys[up] <= key) break;
      this.keys[i] = this.keys[up];
      this.items[i] = this.items[up];
      i = up;
    }
    this.keys[i] = key;
    this.items[i] = item;
  }
  pop() {
    const top = this.items[0];
    const key = this.keys.pop();
    const item = this.items.pop();
    const size = this.items.length;
    if (size) {
      let i = 0;
      for (;;) {
        let down = 2 * i + 1;
        if (down >= size) break;
        if (down + 1 < size && this.keys[down + 1] < this.keys[down]) down++;
        if (this.keys[down] >= key) break;
        this.keys[i] = this.keys[down];
        this.items[i] = this.items[down];
        i = down;
      }
      this.keys[i] = key;
      this.items[i] = item;
    }
    return top;
  }
}

const directionOf = ([x0, y0], [x1, y1]) => Math.atan2(y1 - y0, (x1 - x0) * Math.cos((y0 * Math.PI) / 180));

/** 방향까지 정한 변의 모양 */
export function directedLine(graph, directed) {
  const line = edgeLine(graph, directed >> 1);
  return directed & 1 ? line.reverse() : line;
}

/** 두 방향의 차이(도). 왼쪽이 +, 오른쪽이 - */
export function turnBetween(come, go) {
  let turn = ((go - come) * 180) / Math.PI;
  if (turn > 180) turn -= 360;
  if (turn <= -180) turn += 360;
  return turn;
}

/** 변의 처음과 끝 방향. 여러 번 쓰이므로 처음 볼 때 한 번만 계산한다 */
function headings(graph) {
  graph.leave ??= new Float32Array(graph.from.length * 2).fill(NaN);
  return (directed) => {
    // 거꾸로 가는 변의 처음 방향 + 180도 = 바로 가는 변의 끝 방향
    if (Number.isNaN(graph.leave[directed])) {
      const line = directedLine(graph, directed);
      const ahead = line.find((point) => metersBetween(line[0], point) >= 3) ?? line.at(-1); // 아주 짧은 조각은 방향이 흔들린다
      graph.leave[directed] = directionOf(line[0], ahead);
    }
    return graph.leave[directed];
  };
}

/** 출발지와 도착지 가까이에서 이 방법으로 갈 수 있는, 서로 이어진 길. 없으면 { error } */
export function findEnds(graph, start, goal, mode) {
  const car = mode === 'car';
  const part = car ? graph.carPart : graph.footPart;
  const bits = car ? CAR_FORWARD | CAR_BACK : FOOT;
  const joined = (e) => graph.bits[e] & bits && part[graph.from[e]] && part[graph.from[e]] === part[graph.to[e]];
  const partOf = (e) => part[graph.from[e]];
  const a = nearestEdge(graph, start, joined, MAX_OFF_ROAD);
  if (!a) return { error: 'start-far' };
  let b = nearestEdge(graph, goal, joined, MAX_OFF_ROAD);
  if (!b) return { error: 'goal-far' };
  if (partOf(a.edge) !== partOf(b.edge)) {
    b = nearestEdge(graph, goal, (e) => joined(e) && partOf(e) === partOf(a.edge), b.distance + SAME_ISLAND);
    if (!b) return { error: 'apart' };
  }
  return { a, b };
}

/**
 * 가장 빨리 가는 길. mode: 'car' | 'walk'. start, goal은 [경도, 위도]
 * 돌려주는 값 { seconds, meters, line, edges: 방향까지 정한 변들, cuts: [처음 변에서 건너뛴 m, 마지막 변에서 간 m], start, goal }
 * 못 찾으면 { error: 'start-far' | 'goal-far' | 'apart' }. 이어진 길인데 받아 둔 칸 안에서만 못 찾았으면 short: true
 */
export function findRoute(graph, start, goal, mode) {
  const car = mode === 'car';
  const canGo = car
    ? (d) => graph.bits[d >> 1] & (d & 1 ? CAR_BACK : CAR_FORWARD)
    : (d) => graph.bits[d >> 1] & FOOT;
  const { a, b, error } = findEnds(graph, start, goal, mode);
  if (error) return { error };

  const speed = car
    ? (e) => graph.speed[e] / 3.6
    : (e) => (graph.kind[e] === STEPS ? WALK_SPEED / 1.6 : WALK_SPEED);
  graph.fastest ??= graph.speed.reduce((max, v) => Math.max(max, v), 0) / 3.6;
  const fastest = car ? graph.fastest : WALK_SPEED;
  const [gx, gy] = b.point;
  const narrow = Math.cos((gy * Math.PI) / 180) * .999; // 남은 거리를 실제보다 길게 보지 않게 한다
  const left = (n) => {
    const [x, y] = nodeAt(graph, n);
    return (Math.hypot((x - gx) * narrow, y - gy) * METERS * .999) / fastest;
  };

  const heading = headings(graph);
  const bigRoads = (n) => {
    let count = 0;
    for (let i = graph.first[n]; i < graph.first[n + 1]; i++) if (graph.kind[graph.out[i] >> 1] <= BIG_ROAD) count++;
    return count;
  };
  const turnCost = (d, next) => {
    const turn = turnBetween(heading(d ^ 1) + Math.PI, heading(next));
    const wrapped = turn > 180 ? turn - 360 : turn < -180 ? turn + 360 : turn;
    if (Math.abs(wrapped) > 135) return SHARP_TURN;
    return wrapped > 45 ? LEFT_TURN : wrapped < -45 ? RIGHT_TURN : 0;
  };

  const GOAL = graph.from.length * 2;
  const cost = new Float64Array(GOAL + 1).fill(Infinity); // 그 변의 끝까지 가는 데 걸리는 시간
  const before = new Int32Array(GOAL + 1).fill(-1);
  const done = new Uint8Array(GOAL + 1);
  const since = new Float32Array(GOAL + 1).fill(SAME_CROSSING); // 신호를 기다린 뒤로 간 거리(m)
  const queue = new Queue();
  const reach = (d, seconds, previous, rest) => {
    if (seconds >= cost[d]) return;
    cost[d] = seconds;
    before[d] = previous;
    queue.push(d, seconds + rest);
  };
  /** 그 변에서 도착지까지 가는 거리 */
  const goalAlong = (d) => (d & 1 ? b.total - b.along : b.along);

  let lastEdge = -1; // 도착지가 있는 변(방향까지)
  const finish = (d, seconds, previous) => { if (seconds < cost[GOAL]) { lastEdge = d; reach(GOAL, seconds, previous, 0); } };

  for (const d of [a.edge * 2, a.edge * 2 + 1]) {
    if (!canGo(d)) continue;
    const skipped = d & 1 ? a.total - a.along : a.along;
    if (a.edge === b.edge && goalAlong(d) >= skipped) finish(d, (goalAlong(d) - skipped) / speed(a.edge), -1);
    reach(d, (a.total - skipped) / speed(a.edge), -1, left(endOf(graph, d)));
  }

  while (queue.size) {
    const d = queue.pop();
    if (d === GOAL) break;
    if (done[d]) continue;
    done[d] = 1;
    const n = endOf(graph, d);
    const alone = graph.first[n + 1] - graph.first[n] === 1;
    const waits = car && since[d] >= SAME_CROSSING && bigRoads(n) >= 4;
    const passed = waits ? 0 : since[d];
    const banned = car ? graph.banned.get(d) : null;
    for (let i = graph.first[n]; i < graph.first[n + 1]; i++) {
      const next = graph.out[i];
      if (done[next] || !canGo(next) || banned?.includes(next)) continue;
      const back = next === (d ^ 1);
      if (back && !alone) continue;
      const e = next >> 1;
      const at = cost[d] + (car ? (back ? DEAD_END : turnCost(d, next)) + (waits ? CROSSING : 0) : 0);
      if (e === b.edge) finish(next, at + goalAlong(next) / speed(e), d);
      const arrive = at + graph.length[e] / speed(e);
      if (arrive < cost[next]) since[next] = passed + graph.length[e];
      reach(next, arrive, d, left(endOf(graph, next)));
    }
  }
  if (cost[GOAL] === Infinity) return { error: 'apart', short: true };

  const edges = [lastEdge];
  for (let d = before[GOAL]; d !== -1; d = before[d]) edges.push(d);
  edges.reverse();
  const cuts = [edges[0] & 1 ? a.total - a.along : a.along, goalAlong(lastEdge)];
  const line = joinLine(graph, edges, a.point, cuts, b.point);
  let meters = 0;
  for (let i = 1; i < line.length; i++) meters += metersBetween(line[i - 1], line[i]);
  // 길에서 가게까지, 내 자리에서 길까지는 걸어서 간다
  const offRoad = a.distance + b.distance;
  return { mode, seconds: cost[GOAL] + (car ? 0 : offRoad / WALK_SPEED), meters: meters + (car ? 0 : offRoad), line, edges, cuts, start, goal };
}

/** 지나가는 변들을 한 줄로 잇는다. 처음과 마지막 변은 실제로 지나는 만큼만 */
function joinLine(graph, edges, startPoint, [skipped, reached], goalPoint) {
  const line = [startPoint];
  edges.forEach((d, i) => {
    const points = directedLine(graph, d);
    let passed = 0;
    for (let j = 0; j < points.length; j++) {
      if (j) passed += metersBetween(points[j - 1], points[j]);
      if (i === 0 && passed <= skipped + .01) continue;
      if (i === edges.length - 1 && passed >= reached - .01) break;
      const [x, y] = line.at(-1);
      if (points[j][0] !== x || points[j][1] !== y) line.push(points[j]);
    }
  });
  line.push(goalPoint);
  return line;
}
