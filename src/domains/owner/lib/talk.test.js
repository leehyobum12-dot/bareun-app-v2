import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CONTACT, contactIn, HOLD, holdIn, pickTalks } from './talk.js'

test('화면과 DB가 같은 식으로 확인한다', () => {
  const sql = readFileSync(new URL('../../../../supabase/sql/owner_talk.sql', import.meta.url), 'utf8')
  for (const re of [...CONTACT.map(([r]) => r), ...HOLD.map(([, r]) => r)]) assert.ok(sql.includes(`'${re}'`), re)
})

test('연락처와 바깥 주소를 찾는다', () => {
  for (const text of ['010-1234-5678', '전화 01012345678요', '064) 123-4567', '02 123 4567']) assert.match(contactIn(text), /전화번호/)
  assert.match(contactIn('900101-1234567'), /주민등록번호/)
  assert.match(contactIn('HTTPS://a.test'), /바깥 주소/)
  assert.match(contactIn('me@example.test'), /이메일/)
  assert.equal(contactIn('2026-12-28에 100,000원, 하루 120그릇, 2027년 시급 10,700원'), null)
})

test('가격 맞추기, 불매, 명단은 운영자가 먼저 본다', () => {
  assert.equal(holdIn('이 동네는 다 같이\n가격 올리면 어때요'), 'price')
  assert.equal(holdIn('배달비 통일하죠'), 'price')
  assert.equal(holdIn('그 업체랑 거래하지 맙시다'), 'boycott')
  assert.equal(holdIn('블랙리스트 만들어요'), 'people')
  assert.equal(holdIn('재료값이 올라 메뉴를 줄였어요. 직원 모두 힘들어해요'), null)
})

test('비슷한 가게를 골라도 읽을거리는 남고 내 글은 빠진다', () => {
  const posts = [{ id: 1, topic: 'save', official: true }, { id: 2, topic: 'save', alike: true }, { id: 3, topic: 'run', alike: true }, { id: 4, topic: 'save' }, { id: 5, topic: 'save', mine: true, near: true }]
  assert.deepEqual(pickTalks(posts, { filter: 'alike', topic: 'save' }).map((p) => p.id), [1, 2])
  assert.deepEqual(pickTalks(posts, { filter: 'near', topic: '' }).map((p) => p.id), [1])
  assert.equal(pickTalks(posts, { filter: 'all', topic: '' }).length, 5)
})
