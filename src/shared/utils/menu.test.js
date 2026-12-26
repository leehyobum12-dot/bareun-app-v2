import assert from 'node:assert/strict'
import { test } from 'node:test'
import { menuList, previewMenus } from './menu.js'

test('메뉴 글자를 이름으로 나눈다', () => {
  assert.deepEqual(menuList('갈비탕,설렁탕, 도가니탕,갈비탕'), ['갈비탕', '설렁탕', '도가니탕'])
  assert.deepEqual(menuList('모둠회(광어, 우럭), 물회'), ['모둠회(광어, 우럭)', '물회'])
  assert.deepEqual(menuList(null), [])
})

test('들어가는 메뉴만 온전히 보여 주고 나머지는 센다', () => {
  assert.deepEqual(previewMenus(['갈비찜', '갈비탕', '낙지가리탕', '전복가리탕'], 11), { shown: ['갈비찜', '갈비탕'], rest: 2 })
  assert.deepEqual(previewMenus(['백반', '정식'], 11), { shown: ['백반', '정식'], rest: 0 })
})

test('첫 메뉴는 길어도 보여 주고, 메뉴가 없으면 비어 있다', () => {
  assert.deepEqual(previewMenus(['해비치 나인티나인 바 & 레스토랑', '커피'], 11), { shown: ['해비치 나인티나인 바 & 레스토랑'], rest: 1 })
  assert.deepEqual(previewMenus([], 11), { shown: [], rest: 0 })
})
