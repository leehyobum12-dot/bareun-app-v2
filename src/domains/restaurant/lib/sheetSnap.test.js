import assert from 'node:assert/strict'
import { test } from 'node:test'
import { snapTo } from './sheetSnap.js'

const STOPS = { list: 0, map: 400, hidden: 520 }

test('천천히 놓으면 가장 가까운 자리에 멈춘다', () => {
  assert.equal(snapTo('map', 150, 0, STOPS), 'list')
  assert.equal(snapTo('list', 300, 0.1, STOPS), 'map')
  assert.equal(snapTo('map', 440, 0, STOPS), 'map')
  assert.equal(snapTo('map', 480, -0.1, STOPS), 'hidden')
})

test('튕기면 그 방향의 다음 자리로 간다', () => {
  assert.equal(snapTo('list', 40, 1, STOPS), 'map')
  assert.equal(snapTo('map', 410, 1, STOPS), 'hidden')
  assert.equal(snapTo('hidden', 510, -1, STOPS), 'map')
  assert.equal(snapTo('map', 390, -1, STOPS), 'list')
})

test('튕기다 다음 자리를 조금 지나쳐도 그 자리에 멈추고, 많이 지나치면 더 간다', () => {
  assert.equal(snapTo('hidden', 380, -1, STOPS), 'map')
  assert.equal(snapTo('hidden', 300, -1, STOPS), 'list')
  assert.equal(snapTo('list', 430, 1, STOPS), 'map')
  assert.equal(snapTo('list', 480, 1, STOPS), 'hidden')
})

test('끌던 방향을 되돌려 튕기면 처음 자리로 돌아온다', () => {
  assert.equal(snapTo('map', 300, 1, STOPS), 'map')
  assert.equal(snapTo('map', 450, -1, STOPS), 'map')
})

test('끝까지 끈 뒤 튕겨도 끝자리에 멈춘다', () => {
  assert.equal(snapTo('map', 520, 2, STOPS), 'hidden')
  assert.equal(snapTo('map', 0, -2, STOPS), 'list')
})
