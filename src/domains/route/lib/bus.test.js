import assert from 'node:assert/strict';
import { test } from 'node:test';
import { between, byRoute, uniqueStops } from './bus.js';

test('두 도시 자료에 함께 있는 정류장은 하나만 남긴다', () => {
  const stop = (id, name, lat) => ({ id, name, lat, lng: 126.5 });
  assert.deepEqual(uniqueStops([stop('A', '시청', 33.5), stop('B', '시청', 33.50005), stop('C', '시청', 33.501), stop('D', '학교', 33.5)]).map((s) => s.id), ['A', 'C', 'D']);
});

test('노선마다 먼저 오는 버스와 다음 버스를 묶는다', () => {
  const lines = byRoute([{ route: '1', seconds: 60 }, { route: '2', seconds: 90 }, { route: '1', seconds: 600 }, { route: '1', seconds: 1200 }]);
  assert.deepEqual(lines.map((l) => [l.route, l.seconds, l.next]), [['1', 60, 600], ['2', 90, null]]);
});

test('버스를 옛 자리와 새 자리 사이로 옮긴다', () => {
  const moved = between([{ id: 'a', lat: 0, lng: 0 }], [{ id: 'a', lat: 2, lng: 4 }, { id: 'b', lat: 9, lng: 9 }], .5);
  assert.deepEqual(moved.map((b) => [b.lat, b.lng]), [[1, 2], [9, 9]]);
});
