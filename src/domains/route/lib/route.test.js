// 길찾기 계산. 실행: node --test src/domains/route/lib/route.test.js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ROUTE_AREAS, routeAreaAt } from './areas.js';
import { buildGraph, metersBetween, readGraph } from './graph.js';
import { guide, sightsAround } from './guide.js';
import { findRoute } from './search.js';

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

test('앱에 올린 길 자료로 실제 길을 찾는다', () => {
  for (const { file, box } of ROUTE_AREAS) {
    const graph = readGraph(readFileSync(new URL(`../../../../public/assets/route/${file}.bin`, import.meta.url)));
    assert.ok(graph.from.length > 10000 && box[0] < box[2]);
  }
  const graph = readGraph(readFileSync(new URL('../../../../public/assets/route/jeju-20261216.bin', import.meta.url)));
  const [airport, jungmun, cityHall, dongmun, udo] = [[126.493, 33.5067], [126.4123, 33.2496], [126.5312, 33.4996], [126.5262, 33.5115], [126.953, 33.504]];
  const drive = findRoute(graph, airport, jungmun, 'car');
  assert.ok(drive.meters > 33000 && drive.meters < 43000, String(drive.meters));
  assert.ok(drive.seconds > 40 * 60 && drive.seconds < 75 * 60, String(drive.seconds));
  const steps = guide(graph, drive);
  assert.ok(Math.abs(steps.reduce((sum, s) => sum + s.meters, 0) - drive.meters) < 100);
  assert.ok(steps.length < 40);
  const walk = findRoute(graph, cityHall, dongmun, 'walk');
  assert.ok(walk.meters > metersBetween(cityHall, dongmun) && walk.meters < 2500);
  assert.equal(findRoute(graph, airport, udo, 'car').error, 'apart'); // 우도는 배를 타야 한다
  assert.ok(routeAreaAt(airport) && !routeAreaAt([126.978, 37.5665]));
});
