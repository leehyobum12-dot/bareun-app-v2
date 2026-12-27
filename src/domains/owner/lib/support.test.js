import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pickPrograms } from './support.js'

const row = (id, more = {}) => ({ id, name: '지원', target: '소상공인', field: '고용·창업', sido: null, sigungu: null, due_end: null, ...more })

test('우리 지역, 기한, 전국으로 나누고 다른 시·군·구와 먼 분야는 뺀다', () => {
  const got = pickPrograms([
    row('nation'), row('jeju', { sido: '제주특별자치도' }), row('soon', { due_end: '2027-01-05' }), row('later', { due_end: '2027-02-01' }),
    row('other', { sido: '제주특별자치도', sigungu: '서귀포시' }), row('farm', { field: '농림축산어업' }),
    row('food', { field: '보건·의료', name: '음식점 환경개선' }), row('gone'),
  ], { sigungu: '제주시' }, ['gone'])
  assert.deepEqual(got.dated.map((p) => p.id), ['soon', 'later'])
  assert.deepEqual(got.local.map((p) => p.id), ['jeju'])
  assert.deepEqual(got.national.map((p) => p.id), ['food', 'nation'])
  assert.equal(got.hidden, 1)
})
