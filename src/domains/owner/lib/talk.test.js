import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CONTACT, contactIn, HOLD, HOLDS, holdIn, pickTalks } from './talk.js'

test('화면과 DB가 같은 식으로 확인한다', () => {
  const sql = readFileSync(new URL('../../../../supabase/sql/talk_words.sql', import.meta.url), 'utf8')
  for (const re of [...CONTACT.map(([r]) => r), ...HOLD.map(([, r]) => r)]) assert.ok(sql.includes(`'${re}'`), re)
})

test('연락처와 바깥 주소를 찾는다', () => {
  for (const text of ['010-1234-5678', '전화 01012345678요', '064) 123-4567', '02 123 4567']) assert.match(contactIn(text), /전화번호/)
  assert.match(contactIn('900101-1234567'), /주민등록번호/)
  assert.match(contactIn('HTTPS://a.test'), /바깥 주소/)
  assert.match(contactIn('me@example.test'), /이메일/)
  for (const text of ['공일공 일이삼사 오육칠팔', '010 일이삼사 5678', '0 1 0 1 2 3 4 5 6 7 8']) assert.match(contactIn(text), /전화번호/)
  assert.match(contactIn('제 계좌 110-123-456789로 보내 주세요'), /계좌/)
  for (const text of ['bit.ly/abc123', 'smartstore.naver.com/abc', 'www.go.kr.evil.com', 'https://www.hometax.go.kr.evil.com']) assert.match(contactIn(text), /바깥 주소/, text)
  for (const text of ['카톡 아이디 gukbap77', '인스타 @gukbap_jeju']) assert.match(contactIn(text), /아이디/)
  for (const text of ['홈택스 www.hometax.go.kr 들어가면 있어요', 'https://www.hometax.go.kr/a', 'hometax.go.kr.', '은행에 2026-12-28에 다녀왔어요']) assert.equal(contactIn(text), null, text)
  assert.equal(contactIn('2026-12-28에 100,000원, 하루 120그릇, 2027년 시급 10,700원'), null)
})

test('가격 맞추기, 불매, 명단은 운영자가 먼저 본다', () => {
  assert.equal(holdIn('이 동네는 다 같이\n가격 올리면 어때요'), 'price')
  assert.equal(holdIn('배달비 통일하죠'), 'price')
  assert.equal(holdIn('그 업체랑 거래하지 맙시다'), 'boycott')
  assert.equal(holdIn('블랙리스트 만들어요'), 'people')
  for (const [text, kind] of [
    ['국밥집은 1만원 밑으로 팔지 맙시다', 'price'], ['내년부터 모두 1,000원씩 인상합시다', 'price'], ['일요일은 다 같이 문 닫읍시다', 'price'], ['국밥 만원으로 다음 달에 올릴 거예요', 'price'],
    ['그 업체랑은 거래 끊읍시다', 'boycott'], ['그 배달앱 다 같이 탈퇴합시다', 'boycott'], ['일하던 그 사람 절대 쓰지 마세요', 'people'], ['검은 차 12가3456 봤어요', 'people'],
    ['미친놈이에요', 'insult'], ['정책자금 100% 받아 드립니다', 'ad'], ['매출 빼면 세금 안 내요', 'law'],
  ]) assert.equal(holdIn(text), kind, text)
  for (const [kind] of HOLD) assert.ok(HOLDS[kind], kind)
  for (const text of ['모두 배달비 할인 행사를 어떻게 정하세요?', '뽑지 말고 키오스크를 들일까 고민이에요', '소독제는 섞어 쓰지 마세요', '다음 달에 메뉴판을 새로 올릴 예정이에요', '2027년 1월 2000원']) assert.equal(holdIn(text), null, text)
  assert.equal(holdIn('재료값이 올라 메뉴를 줄였어요. 직원 모두 힘들어해요'), null)
})

test('비슷한 가게를 골라도 읽을거리는 남고 내 글은 빠진다', () => {
  const posts = [{ id: 1, topic: 'save', official: true }, { id: 2, topic: 'save', alike: true }, { id: 3, topic: 'run', alike: true }, { id: 4, topic: 'save' }, { id: 5, topic: 'save', mine: true, near: true }]
  assert.deepEqual(pickTalks(posts, { filter: 'alike', topic: 'save' }).map((p) => p.id), [1, 2])
  assert.deepEqual(pickTalks(posts, { filter: 'near', topic: '' }).map((p) => p.id), [1])
  assert.equal(pickTalks(posts, { filter: 'all', topic: '' }).length, 5)
})
