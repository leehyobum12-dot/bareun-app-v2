import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readView, saveView } from './savedView.js'

const store = {}
globalThis.sessionStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v } }

test('고른 조건을 되살리고, 하나만 고르던 때의 저장도 읽는다', () => {
  assert.deepEqual(readView(), { food: [], storeKind: [], cert: [], viewMode: 'map' })
  saveView({ food: ['고기', '중식'], storeKind: [], cert: ['안심식당'], viewMode: 'list' })
  assert.deepEqual(readView(), { food: ['고기', '중식'], storeKind: [], cert: ['안심식당'], viewMode: 'list' })
  store['home-view'] = JSON.stringify({ food: '고기', storeKind: null, cert: '없는 인증', viewMode: 'x' })
  assert.deepEqual(readView(), { food: ['고기'], storeKind: [], cert: [], viewMode: 'map' })
  store['home-view'] = '{'
  assert.deepEqual(readView().food, [])
})
