// 출발지 찾기. 실행: node --test src/domains/route/lib/places.test.js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PLACES } from './areas.js';
import { unpack } from './graph.js';
import { findPlaces, plain, PLACE_FILES, readPlaces } from './places.js';

const places = PLACE_FILES.flatMap((file) => readPlaces(unpack(readFileSync(`public/assets/find/${PLACES}/${file}.bin`))));
const SEOUL = [126.978, 37.5665];
const JEJU = [126.53, 33.5];
const first = (text, near = SEOUL) => findPlaces(places, text, near)[0];
const close = ({ at }, [lng, lat], km = 1) => Math.hypot((at[0] - lng) * 88.5, (at[1] - lat) * 111.2) < km;

test('역, 공항, 큰 시설을 이름 그대로 찾는다', () => {
  assert.ok(close(first('서울역'), [126.9716, 37.5547]));
  assert.ok(close(first('부산역', [129.04, 35.11]), [129.0415, 35.1152]));
  assert.ok(close(first('에버랜드'), [127.2026, 37.292]));
  assert.ok(close(first('인천국제공항'), [126.4406, 37.4602], 2));
});

test('흔히 줄여 부르는 이름과 띄어쓰기를 맞춘다', () => {
  assert.equal(plain('서울특별시청'), '서울시청');
  assert.equal(first('제주공항', JEJU).name, '제주국제공항');
  assert.ok(close(first('서울 시청'), [126.978, 37.5665]));
  assert.equal(first('강남').name, '강남역');
});

test('같은 이름이면 가게에서 가까운 곳, 지역을 붙이면 그 지역부터 보인다', () => {
  assert.match(first('은마아파트').area, /서울/);
  assert.match(first('부산 은마아파트').area, /부산/);
});

test('영어 이름으로도 찾는다', () => {
  assert.equal(first('Seoul Station').name, '서울역');
});

test('없는 이름과 빈 글자에는 아무것도 보이지 않는다', () => {
  assert.deepEqual(findPlaces(places, '없는이름쀍', SEOUL), []);
  assert.deepEqual(findPlaces(places, '  ', SEOUL), []);
});
