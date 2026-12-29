// 적은 글에 맞는 답을 찾는 규칙. 실행: node --test src/domains/support/lib/helpBot.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findAnswer, FIRST_TOPICS, MORE_TOPICS, TOPICS } from './helpBot.js'
import { REASONS } from './feedback.js'

const keyOf = (text) => findAnswer(text).topic?.key

test('자주 묻는 말에 맞는 답을 찾는다', () => {
  const expected = {
    withdraw: ['탈퇴하고 싶어요', '계정 삭제는 어떻게 해요', 'How do I delete my account?', '怎么注销账号', '退会したい'],
    login: ['로그인이 안 돼요', '카카오 로그인 오류', "I can't log in", 'ログインできない', 'không đăng nhập được'],
    wrong: ['전화번호가 달라요', '영업시간이 틀렸어요', '이 식당 폐업했어요', '메뉴 가격이 바뀌었어요', '식당 인증이 잘못됐어요'],
    cert: ['인증 마크가 뭐예요?', '안심식당이 뭔가요', '인증 배지는 무슨 뜻이에요'],
    owner: ['우리 가게 등록하고 싶어요', '사장님인데 어떻게 시작해요?', '저희 식당 전화번호를 바꾸고 싶어요'],
    location: ['내 위치가 안 나와요', '개인정보는 어떻게 쓰나요', '위치 권한'],
    alerts: ['알림 끄고 싶어요', '알림이 안 와요'],
    reply: ['답변은 언제 와요', '문의한 거 어디서 봐요'],
    language: ['영어로 바꾸고 싶어요', '한국어로 바꾸고 싶어요'],
    local: ['아는 식당을 추천하고 싶어요'],
    ai: ['AI 추천이 안 돼요', 'AI한테 물어봤는데 쉬고 있대요'],
    stamps: ['밥도장이 뭐예요', '다녀온 식당은 어디서 봐요'],
    order: ['한국어로 주문하고 싶어요', 'How do I order in Korean?', '韓国語で注文したい'],
    abroad: ['해외 한식당은 어디 있어요', 'Korean restaurants abroad', '海外の韓国料理店'],
    save: ['식당 저장은 어떻게 해요', '단골이 뭐예요'],
    rights: ['제 사진이 허락 없이 올라왔어요', '저작권 침해예요'],
  }
  for (const [key, texts] of Object.entries(expected)) for (const text of texts) assert.equal(keyOf(text), key, text)
})

test('모르는 질문과 고장은 지어내지 않고 문의로 넘긴다', () => {
  assert.deepEqual(findAnswer('어제 올린 사진이 안 보여요'), { reason: 'error' })
  assert.deepEqual(findAnswer('저장한 식당이 안 보여요'), { reason: 'error' })
  assert.deepEqual(findAnswer('밥도장이 사라졌어요'), { reason: 'error' })
  assert.deepEqual(findAnswer('제휴를 하고 싶습니다'), { reason: 'etc' })
  assert.equal(keyOf('ai là chủ ứng dụng này'), undefined)
})

test('위급한 말에는 전화번호를, 건강 질문에는 판단하지 않는다는 말을 먼저 한다', () => {
  assert.match(findAnswer('죽고 싶어요').note, /109/)
  assert.match(findAnswer('숨을 못 쉬겠어요').note, /119/)
  assert.match(findAnswer('I want to die', 'en').note, /109/)
  assert.ok(findAnswer('당뇨인데 먹어도 되나요').health)
})

test('질문마다 갈 곳과 문의 종류가 맞고 한 번씩만 나온다', () => {
  const reasons = REASONS.inquiry.map(([key]) => key)
  for (const t of TOPICS) {
    assert.ok(reasons.includes(t.reason), t.key)
    assert.match(t.to[1], /^\//)
    assert.ok(t.ask && t.answer && t.words instanceof RegExp)
  }
  assert.equal(new Set([...FIRST_TOPICS, ...MORE_TOPICS]).size, TOPICS.length)
})
