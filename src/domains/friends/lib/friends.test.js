import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isId, mergeMessages } from './friends.js'

const at = (id, minute, more) => ({ id, at: `2026-12-28T10:${String(minute).padStart(2, '0')}:00.123456+00:00`, ...more })

test('다시 받은 메시지는 한 번만, 보낸 순서로 놓는다', () => {
  const old = [at('a', 1), at('b', 2, { liked: false })]
  assert.deepEqual(mergeMessages(old, [at('b', 2, { liked: true }), at('c', 3)]).map((m) => [m.id, m.liked]), [['a', undefined], ['b', true], ['c', undefined]])
  assert.deepEqual(mergeMessages(old, [at('z', 0)]).map((m) => m.id), ['z', 'a', 'b'])
  assert.deepEqual(mergeMessages(undefined, []), [])
})

test('주소의 번호는 정해진 모양만 받는다', () => {
  assert.ok(isId('10000000-0000-4000-8000-000000000001'))
  for (const bad of [undefined, '', '1', '10000000-0000-4000-8000-00000000000g', '../admin']) assert.ok(!isId(bad))
})
