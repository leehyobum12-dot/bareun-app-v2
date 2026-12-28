// node --test src/domains/stamps/lib/stamps.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gradeOf, guideBadges, monthGoal, newSeal, visitNews } from './stamps.js'

const place = (id, visits, first = '2026-11-03') => ({ id, visits, first })
const data = (...places) => ({ places, today: '2026-12-23', keeper: false })

test('등급: 다녀올 때마다 1점, 처음 간 식당은 2점', () => {
  assert.equal(gradeOf(data()).now, undefined)
  assert.equal(gradeOf(data()).next.name, '한 그릇')
  assert.equal(gradeOf(data(place(1, 1))).points, 2)
  assert.equal(gradeOf(data(place(1, 3))).left, 1)
  assert.equal(gradeOf(data(place(1, 4))).now.name, '3첩 밥상')
  assert.deepEqual([gradeOf(data(place(1, 99))).now.name, gradeOf(data(place(1, 99))).next], ['9첩 밥상', undefined])
})

test('이번 달 목표: 이번 달에 처음 간 식당만 세고, 이룬 달은 남는다', () => {
  assert.deepEqual(monthGoal(data(place(1, 5), place(2, 1, '2026-12-01'))), { have: 1, months: 0 })
  assert.deepEqual(monthGoal(data(place(1, 1), place(2, 1), place(3, 1, '2026-12-01'))), { have: 1, months: 1 })
})

test('새로 이룬 것만 알린다', () => {
  assert.equal(visitNews(data(), data(place(1, 1, '2026-12-23'))), "첫 끼니 도장을 찍었어요! 이제 '한 그릇' 등급이에요.")
  assert.equal(visitNews(data(place(1, 1)), data(place(1, 2))), '다녀온 기록을 남겼어요.')
  const one = [place(1, 3), place(2, 1, '2026-12-01')]
  assert.equal(visitNews(data(...one), data(...one, place(3, 1, '2026-12-23'))), '이번 달 목표도 이뤘어요.')
})

test('동네 길잡이: 한 동네의 서로 다른 식당 수', () => {
  const at = (id, emd, visits = 1) => ({ ...place(id, visits), emd })
  const two = [at(1, '연동', 9), at(2, '연동')]
  assert.deepEqual(guideBadges(data(...two)).map((b) => [b.name, b.done, b.text]), [['연동 길잡이', false, '2 / 3곳']])
  assert.match(visitNews(data(...two), data(...two, at(3, '연동'))), /연동 길잡이 뱃지를 받았어요!/)
  assert.equal(guideBadges(data(at(1, '가'), at(2, '나'), at(3, '다'), at(4, '라'))).length, 3)
})

test('방금 찍은 도장 그림: 새로 받거나 오른 도장, 없으면 밥그릇', () => {
  assert.deepEqual(newSeal(data(), data(place(1, 1))), { name: 'first', level: undefined })
  assert.deepEqual(newSeal(data(place(1, 1)), data(place(1, 2))), { name: 'first' })
  assert.deepEqual(newSeal(data(place(1, 2)), data(place(1, 3))), { name: 'regular', level: 3 })
  assert.deepEqual(newSeal(data(place(1, 4)), data(place(1, 5))), { name: 'regular', level: 5 })
  const at = (id) => ({ ...place(id, 1), emd: '연동' })
  assert.deepEqual(newSeal(data(at(1), at(2)), data(at(1), at(2), at(3))), { name: 'guide', level: 3 })
})
