import test from 'node:test'
import assert from 'node:assert/strict'
import { spread as arrange } from './spread.js'

const place = (x, y, weight = 1) => ({ x, y, weight, full: [60, 44], small: [44, 26] })
const WIDE = { left: -500, top: -500, right: 500, bottom: 500 }
const spread = (places, view = WIDE) => arrange(places, view)
const clear = (places, { small, offsets }) => {
  const boxes = places.flatMap((p, i) => (offsets[i] ? [{ x: p.x + offsets[i][0], y: p.y + offsets[i][1], size: p[small ? 'small' : 'full'] }] : []))
  return boxes.every((a, i) => boxes.every((b, j) => i === j || Math.abs(a.x - b.x) >= (a.size[0] + b.size[0]) / 2 || Math.abs(a.y - b.y) >= (a.size[1] + b.size[1]) / 2))
}

test('떨어져 있는 이름표는 제자리에 둔다', () => {
  assert.deepEqual(spread([place(0, 0), place(100, 0), place(0, 80)]), { small: false, offsets: [[0, 0], [0, 0], [0, 0]] })
  assert.deepEqual(spread([]).offsets, [])
})

test('겹친 이름표는 서로 밀어내고 개수도 그대로 보여 준다', () => {
  const places = [place(0, 0), place(20, 10), place(10, 60)]
  const result = spread(places)
  assert.equal(result.small, false)
  assert.ok(result.offsets.every(Boolean))
  assert.ok(clear(places, result))
})

test('같은 자리에 있어도 떼어 놓는다', () => {
  const places = [place(5, 5), place(5, 5)]
  assert.ok(clear(places, spread(places)))
})

test('자리가 모자라면 이름만 적고, 그래도 모자라면 식당이 적은 곳부터 뺀다', () => {
  const tight = Array.from({ length: 9 }, (_, i) => place((i % 3) * 30, Math.floor(i / 3) * 16))
  const small = spread(tight)
  assert.equal(small.small, true)
  assert.ok(clear(tight, small))
  const packed = Array.from({ length: 40 }, (_, i) => place(i % 8, Math.floor(i / 8), i))
  const result = spread(packed)
  assert.ok(result.offsets.some((o) => !o))
  assert.ok(result.offsets[39], '식당이 가장 많은 곳은 남는다')
  assert.ok(clear(packed, result))
})

test('보이는 곳 밖으로 밀어내지 않는다', () => {
  const places = [place(100, 30), place(100, 40), place(100, 260)]
  const result = spread(places, { left: 0, top: 0, right: 200, bottom: 240 })
  assert.ok(clear(places, result))
  assert.ok(result.offsets.slice(0, 2).every(([, dy], i) => places[i].y + dy >= 22))
  assert.deepEqual(result.offsets[2], [0, 0], '이미 밖에 있으면 제자리에 둔다')
})
