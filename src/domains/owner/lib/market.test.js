import { test } from 'node:test'
import assert from 'node:assert/strict'
import { amSeller, checksOf, missing, pickPosts, priceText } from './market.js'

const post = (more = {}) => ({ kind: 'sell', category: 'table', title: '작업대', price: 50000, state: '깨끗해요', faults: '없어요', electric: false, gas: null, mark: '', photos: 0, ...more })

test('전기와 가스 제품은 표시 번호와 사진이 있어야 올릴 수 있다', () => {
  assert.equal(missing(post()), null)
  assert.match(missing(post({ electric: true })), /표시의 번호/)
  assert.match(missing(post({ gas: 'LPG', mark: '12-3' })), /사진/)
  assert.equal(missing(post({ gas: 'LPG', mark: '12-3', photos: 1 })), null)
  assert.match(missing(post({ category: 'fire' })), /가스인지/)
  assert.match(missing(post({ faults: '' })), /고장/)
  assert.equal(missing(post({ kind: 'want', price: null, faults: '', electric: true })), null)
})

test('확인할 것은 물건에 맞게 묻는다', () => {
  assert.ok(checksOf(post({ gas: 'LPG' })).some((c) => c.includes('검사 합격')))
  assert.ok(!checksOf(post()).some((c) => c.includes('검사 합격')))
  assert.equal(checksOf(post({ kind: 'want' })).length, 2)
})

test('파는 쪽은 글에 따라 다르다', () => {
  assert.equal(amSeller({ sent: true, offer: null }), false)
  assert.equal(amSeller({ sent: false, offer: null }), true)
  assert.equal(amSeller({ sent: true, offer: {} }), true)
  assert.equal(amSeller({ sent: false, offer: {} }), false)
})

test('값과 고르기', () => {
  assert.equal(priceText(post()), '50,000원')
  assert.equal(priceText(post({ kind: 'give', price: null })), '무료')
  assert.equal(priceText(post({ kind: 'want', price: null })), '가격 협의')
  const posts = [post({ place: '제주시 한림읍' }), post({ place: '서귀포시 중문동', category: 'cold' })]
  assert.equal(pickPosts(posts, { kind: 'sell', category: '', city: '서귀포시' }).length, 1)
})
