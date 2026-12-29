// 실행: node --test src/domains/foreign/lib/foreign.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CITIES, KINDS, mapUrl, startCity } from './abroad.js'
import { cultureOf, orderPhrases } from './culture.js'
import { MOST, PHRASES, toggle } from './order.js'
import { LANGUAGES } from '../../../core/i18n/index.js'

test('처음 도시는 고른 것, 시간대, 언어 순으로 정한다', () => {
  assert.equal(startCity({ saved: 'jakarta', zone: 'Asia/Tokyo', language: 'ja' }).id, 'jakarta')
  assert.equal(startCity({ saved: null, zone: 'Asia/Singapore', language: 'zh-CN' }).id, 'singapore')
  assert.equal(startCity({ saved: '없는 도시', zone: 'Europe/Paris', language: 'ja' }).id, 'tokyo')
  assert.equal(startCity({ saved: null, zone: 'Europe/Paris', language: 'en' }).id, 'new-york')
})

test('식당마다 음식 종류가 있고 이름이 겹치지 않는다', () => {
  const stores = CITIES.flatMap((c) => c.stores)
  for (const { name, kind } of stores) assert.ok(KINDS[kind], name)
  assert.equal(new Set(stores.map((s) => s.name)).size, stores.length)
})

test('지도 주소는 이름과 도시만 넘긴다', () => {
  assert.equal(mapUrl({ name: 'A&B' }, { place: 'Hong Kong' }), 'https://www.google.com/maps/search/?api=1&query=A%26B%20Hong%20Kong')
})

test('주문 문장은 다시 누르면 빠지고 네 개까지 남는다', () => {
  assert.deepEqual(toggle(['가'], '가'), [])
  assert.deepEqual(PHRASES.slice(0, MOST + 1).reduce(toggle, []), PHRASES.slice(1, MOST + 1))
})

test('언어마다 먼저 볼 음식, 예절, 문장이 있고 자료에 있는 것만 가리킨다', () => {
  const leads = LANGUAGES.filter((l) => l.code !== 'ko').map(({ code }) => {
    const { dishes, tips, phrases, foods } = cultureOf(code)
    assert.equal(dishes.length, 4, code)
    assert.equal(tips.length, 3, code)
    assert.equal(foods.length, 4, code)
    for (const item of [...dishes, ...tips, ...foods]) assert.ok(item, code)
    assert.equal(foods[0].name, dishes[0].food)
    for (const phrase of phrases) assert.ok(PHRASES.includes(phrase), phrase)
    return dishes[0].name
  })
  assert.ok(new Set(leads).size > 1)
  assert.deepEqual(cultureOf('fr'), cultureOf('en'))
})

test('주문 문장은 순서만 바뀌고 빠지지 않는다', () => {
  const sorted = orderPhrases(PHRASES, cultureOf('ja').phrases)
  assert.equal(sorted[0], PHRASES[0])
  assert.equal(sorted[1], '한 명이에요. 1인분도 되나요?')
  assert.deepEqual([...sorted].sort(), [...PHRASES].sort())
})
