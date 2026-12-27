// 길찾기 계산. 실행: node --test src/domains/route/lib/route.test.js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inRouteArea, ROADS } from './areas.js';
import { buildGraph, metersBetween, unpack } from './graph.js';
import { guide, sightsAround } from './guide.js';
import { findRoute } from './search.js';
import { filesFor, findRoutes, join } from './tiles.js';

const TWO_WAY = 7; // 자동차 양쪽 + 걷기
const FORWARD = 5; // 자동차는 적힌 방향으로만
const WALK = 4;
/**
 * 바둑판 모양 동네. 연결점 0~8이 200m쯤 간격으로 3×3으로 놓여 있다 (0이 남서쪽, 2가 남동쪽, 8이 북동쪽)
 * edges: [어디서, 어디로, 다니는 방법, 빠르기, 길 이름, 종류]
 */
function town(edges, more = {}) {
  const unit = 1e-5;
  const at = (n) => [(n % 3) * 200, Math.floor(n / 3) * 200];
  const names = [...new Set(edges.map((e) => e[4]).filter(Boolean))];
  const nodes = Array.from({ length: 9 }, (_, n) => at(n));
  return buildGraph({
    unit, names, sights: [], sightX: [], sightY: [], sightRank: [], ban: [],
    nodeX: nodes.map((n) => n[0]), nodeY: nodes.map((n) => n[1]),
    from: edges.map((e) => e[0]), to: edges.map((e) => e[1]), bits: edges.map((e) => e[2]),
    speed: Uint8Array.from(edges.map((e) => e[3] ?? 30)), name: edges.map((e) => names.indexOf(e[4]) + 1), kind: edges.map((e) => e[5] ?? 7),
    bends: edges.map(() => 0), shape: [], carPart: Array(9).fill(1), footPart: Array(9).fill(1), ...more,
  });
}
const spot = (n, dx = 0, dy = 0) => [((n % 3) * 200 + dx) * 1e-5, (Math.floor(n / 3) * 200 + dy) * 1e-5];
const GRID = [[0, 1], [1, 2], [3, 4], [4, 5], [6, 7], [7, 8], [0, 3], [3, 6], [1, 4], [4, 7], [2, 5], [5, 8]];
const passed = (graph, route) => route.edges.map((d) => [graph.from[d >> 1], graph.to[d >> 1]]).map((e) => e.join('-'));

test('같은 길 위에서는 그 사이만 간다', () => {
  const graph = town(GRID.map((e) => [...e, TWO_WAY]));
  const route = findRoute(graph, spot(0, 20), spot(0, 120), 'walk');
  assert.ok(Math.abs(route.meters - 111) < 2, String(route.meters));
  assert.deepEqual(guide(graph, route).map((s) => s.type), ['start', 'arrive']);
});

test('일방통행은 자동차만 돌아가고 걷는 사람은 그대로 간다', () => {
  const graph = town(GRID.map(([a, b]) => (a === 0 && b === 1 ? [a, b, FORWARD] : [a, b, TWO_WAY])));
  assert.deepEqual(passed(graph, findRoute(graph, spot(2, -50), spot(3, 0, -50), 'walk')), ['1-2', '0-1', '0-3']);
  assert.ok(!passed(graph, findRoute(graph, spot(2, -50), spot(3, 0, -50), 'car')).includes('0-1'));
});

test('자동차는 걷는 길로 가지 않는다', () => {
  const graph = town(GRID.map(([a, b]) => (a === 1 && b === 4 ? [a, b, WALK] : [a, b, TWO_WAY])));
  assert.deepEqual(passed(graph, findRoute(graph, spot(1, 0, 5), spot(4, 0, -5), 'walk')), ['1-4']);
  assert.ok(!passed(graph, findRoute(graph, spot(0, 100), spot(7, 0, -50), 'car')).includes('1-4'));
});

test('회전이 금지된 곳에서는 돌지 않는다', () => {
  const edges = GRID.map((e) => [...e, TWO_WAY]);
  const free = town(edges);
  const from = spot(0, 100);
  const to = spot(4, 0, -50);
  assert.deepEqual(passed(free, findRoute(free, from, to, 'car')), ['0-1', '1-4']);
  const come = edges.findIndex(([a, b]) => a === 0 && b === 1) * 2;
  const go = edges.findIndex(([a, b]) => a === 1 && b === 4) * 2;
  const graph = town(edges, { ban: [come, go] });
  assert.notDeepEqual(passed(graph, findRoute(graph, from, to, 'car')), ['0-1', '1-4']);
  assert.deepEqual(passed(graph, findRoute(graph, from, to, 'walk')), ['0-1', '1-4']);
});

test('느린 지름길보다 빠른 길로 돌아간다', () => {
  const fast = [[0, 3], [3, 6], [6, 7], [7, 8]].map((e) => e.join('-'));
  const graph = town(GRID.map((e) => [...e, TWO_WAY, fast.includes(e.join('-')) ? 90 : 8]));
  assert.deepEqual(passed(graph, findRoute(graph, spot(0, 0, 20), spot(8, -20), 'car')), fast);
});

test('꺾는 쪽과 길 이름, 거리를 알려 준다', () => {
  const graph = town(GRID.map(([a, b]) => [a, b, TWO_WAY, 30, a === 1 && b === 4 ? '바른길' : null]));
  const steps = guide(graph, findRoute(graph, spot(0, 100), spot(4, 5, -50), 'walk'));
  assert.deepEqual(steps.map((s) => [s.type, s.road ?? null]), [['start', null], ['left', '바른길'], ['arrive', null]]);
  assert.ok(Math.abs(steps[0].meters - 111) < 3 && Math.abs(steps[1].meters - 167) < 3);
  const back = guide(graph, findRoute(graph, spot(4, 0, -50), spot(0, 100), 'walk'));
  assert.equal(back[1].type, 'right');
});

test('자료에 겹친 점이 있어도 곧은 길에 꺾는 시간을 매기지 않는다', () => {
  const edges = [[3, 4, TWO_WAY], [4, 5, TWO_WAY]];
  const clean = findRoute(town(edges), spot(3, 20), spot(5, -20), 'car');
  const doubled = findRoute(town(edges, { bends: [1, 1], shape: [0, 0, 0, 0] }), spot(3, 20), spot(5, -20), 'car');
  assert.ok(Math.abs(clean.seconds - doubled.seconds) < .1, `${clean.seconds} ${doubled.seconds}`);
});

test('이어지지 않은 곳과 길에서 먼 곳은 까닭을 알려 준다', () => {
  const graph = town([[0, 1, TWO_WAY], [6, 7, TWO_WAY]], { carPart: [1, 1, 0, 0, 0, 0, 2, 2, 0], footPart: [1, 1, 0, 0, 0, 0, 2, 2, 0] });
  assert.equal(findRoute(graph, spot(0), spot(7), 'car').error, 'apart');
  assert.equal(findRoute(graph, [1, 1], spot(7), 'car').error, 'start-far');
  assert.equal(findRoute(graph, spot(0), [1, 1], 'car').error, 'goal-far');
});

test('가게 근처 건물은 가까운 것만, 가게 이름은 빼고', () => {
  const graph = town([[0, 1, TWO_WAY]], { sights: ['학교', '바른식당', '먼 건물'], sightX: [50, 1, 900], sightY: [0, 0, 0], sightRank: [1, 2, 1] });
  assert.deepEqual(sightsAround(graph, spot(0), '바른식당').map((s) => s.name), ['학교']);
});

/** 칸 하나. nodes: [전국 번호, x, y], edges: [전국 번호, 어디서(칸 안의 순번), 어디로, 등급] */
function tile(nodes, edges, more = {}) {
  const step = (values) => values.map((v, i) => v - (values[i - 1] ?? 0));
  return {
    unit: 1e-5, names: ['길'], sights: [], sightX: [], sightY: [], sightRank: [], ban: [],
    nodeId: step(nodes.map((n) => n[0])), nodeX: step(nodes.map((n) => n[1])), nodeY: step(nodes.map((n) => n[2])),
    carPart: nodes.map(() => 1), footPart: nodes.map(() => 1),
    edgeId: step(edges.map((e) => e[0])), from: edges.map((e) => e[1]), to: edges.map((e) => e[2]), kind: edges.map((e) => e[3] ?? 7),
    bits: edges.map(() => TWO_WAY), speed: edges.map(() => 30), name: edges.map(() => 1), bends: edges.map(() => 1), shape: Int8Array.from(edges.flatMap((_, i) => [10 + i, 0])), ...more,
  };
}

test('두 칸을 이으면 경계의 연결점과 겹친 길이 하나가 된다', () => {
  const west = tile([[0, 0, 0], [1, 200, 0], [5, 400, 0]], [[0, 0, 1], [1, 1, 2]], { ban: [2, 11] });
  const east = tile([[1, 200, 0], [5, 400, 0], [6, 600, 0]], [[1, 0, 1], [5, 1, 2]], { names: ['동쪽길'] });
  const graph = join([west, east]);
  assert.deepEqual([graph.nodeX.length, graph.from.length], [4, 3]);
  const route = findRoute(graph, [0, 0], [600e-5, 0], 'walk');
  assert.ok(Math.abs(route.meters - 667) < 2, String(route.meters));
  assert.deepEqual([...graph.name].map((n) => graph.names[n - 1]), ['길', '길', '동쪽길']);
  assert.deepEqual([...graph.shape], [10, 0, 11, 0, 11, 0]); // 겹친 길을 건너뛰어도 굽은 점이 밀리지 않는다
  assert.deepEqual([...graph.banned], [[2, [5]]]); // 전국 번호 11(변 5의 거꾸로)이 이 안의 번호로 바뀐다
  assert.equal(join([{ ...west, main: true, kind: [5, 4] }], 5).from.length, 1);
});

const ROAD_FOLDER = new URL(`../../../../public/assets/route/${ROADS}/`, import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', ROAD_FOLDER)));
const load = async (files, skip) => join(files.map((f) => ({ ...unpack(readFileSync(new URL(`${f}.bin`, ROAD_FOLDER))), main: f.startsWith('main') })), skip);

test('앱에 올린 길 자료로 전국의 실제 길을 찾는다', async () => {
  const at = {
    airport: [126.493, 33.5067], jungmun: [126.4123, 33.2496], udo: [126.953, 33.504], jejuHall: [126.5312, 33.4996], dongmun: [126.5262, 33.5115],
    seoul: [126.9707, 37.5547], gangnam: [127.0276, 37.4979], daejeon: [127.4345, 36.3325], busan: [129.0403, 35.1152],
  };
  const jeju = await findRoutes(index, load, at.airport, at.jungmun);
  assert.ok(jeju.car.meters > 33000 && jeju.car.meters < 43000, String(jeju.car.meters));
  assert.ok(jeju.car.seconds > 40 * 60 && jeju.car.seconds < 75 * 60, String(jeju.car.seconds));
  assert.equal(jeju.walk.error, 'walk-far');
  const steps = guide(jeju.graph, jeju.car);
  assert.ok(Math.abs(steps.reduce((sum, s) => sum + s.meters, 0) - jeju.car.meters) < 100);
  assert.ok(steps.length < 40);
  const { walk } = await findRoutes(index, load, at.jejuHall, at.dongmun);
  assert.ok(walk.meters > metersBetween(at.jejuHall, at.dongmun) && walk.meters < 2500);
  for (const [a, b, low, high] of [['seoul', 'gangnam', 9, 16], ['daejeon', 'busan', 230, 320]]) {
    const { car } = await findRoutes(index, load, at[a], at[b]);
    assert.ok(car.meters > low * 1000 && car.meters < high * 1000, `${a} ${b} ${car.meters}`);
  }
  assert.equal((await findRoutes(index, load, at.airport, at.udo)).car.error, 'apart'); // 우도는 배를 타야 한다
  assert.equal((await findRoutes(index, load, at.seoul, at.airport)).car.error, 'apart');
});

test('먼 길은 사이의 큰길만 받고, 우리나라 밖은 찾지 않는다', () => {
  const near = filesFor(index, [126.978, 37.5665], [126.99, 37.57]);
  assert.ok(near.near.length && !near.main.length);
  const far = filesFor(index, [126.9707, 37.5547], [129.0403, 35.1152]);
  assert.ok(far.main.length && far.near.length < 20, String(far.near.length));
  assert.ok(inRouteArea([126.978, 37.5665]) && inRouteArea([126.493, 33.5067]) && !inRouteArea([139.7, 35.6]));
});
