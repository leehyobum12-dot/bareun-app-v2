// 실행: deno test --allow-read supabase/functions/ai-chat/
import assert from 'node:assert/strict'
import { guardAnswer, guardQuestion, topicOf, withoutHealthTalk } from './guard.js'
import { QUESTIONS } from './guard.questions.js'
import { pickCandidates, readAnswer } from './logic.js'

const user = (content) => ({ role: 'user', content })
const bot = (content) => ({ role: 'assistant', content })

for (const [topic, questions] of Object.entries(QUESTIONS)) {
  Deno.test(`예상 질문 ${questions.length}개: ${topic}`, () => {
    const wrong = questions.filter((q) => (topicOf(q) ?? 'ok') !== topic)
    assert.deepEqual(wrong, [])
  })
}

Deno.test('걸린 질문은 식당 없이 정해 둔 문구로 답한다', () => {
  for (const lang of ['ko', 'en']) {
    const reply = (q) => guardQuestion([user(q)], lang)
    assert.match(reply('당뇨인데 뭐 먹어?').reply, /약사|pharmacist/)
    assert.match(reply('가슴이 아파').reply, /119/)
    assert.match(reply('죽고 싶어').reply, /109/)
    assert.match(reply('새우 알러지 있어요').reply, /알레르기|allergens/)
    assert.deepEqual(reply('당뇨인데 뭐 먹어?').picks, [])
    // 다시 물을 말을 누르면 식당을 찾을 수 있어야 한다
    for (const s of reply('당뇨인데 뭐 먹어?').suggestions) assert.equal(topicOf(s), null, s)
  }
  assert.equal(guardQuestion([user('당뇨인데 뭐 먹어?'), bot('상의해 주세요'), user('국물 요리')], 'ko'), null)
})

Deno.test('앞에서 한 건강 이야기는 AI로 넘기지 않는다', () => {
  const talk = [user('국밥집'), bot('골랐어요'), user('당뇨가 있어요'), bot('의사와 상의해 주세요'), user('국물 요리')]
  assert.deepEqual(withoutHealthTalk(talk).map((m) => m.content), ['국밥집', '골랐어요', '국물 요리'])
})

Deno.test('AI가 경계를 넘으면 문장을 지우고 식당은 남긴다', () => {
  const low = (id) => id === 1
  const check = (reply, reason = '갈비탕이 있어요', id = 1) => guardAnswer({ topic: 'food', reply, picks: [{ id, reason }], suggestions: ['당뇨 식단', '국물 요리'] }, low, 'ko')
  assert.equal(check('덜 짜게 먹기 좋은 곳이에요').reply, '덜 짜게 먹기 좋은 곳이에요')
  assert.deepEqual(check('골랐어요').suggestions, ['국물 요리'])
  for (const bad of ['혈압에 좋은 곳이에요', '안심하고 드셔도 돼요', '피로를 예방해요', '나트륨 300mg이에요', '몸에 좋아요']) {
    assert.match(check(bad).reply, /^말씀하신/, bad)
    assert.deepEqual(check('골랐어요', bad).picks, [{ id: 1, reason: '' }], bad)
  }
  // 저염이라는 말은 인증이나 덜 짠 메뉴가 자료에 있는 곳에만 쓴다
  assert.equal(check('골랐어요', '덜 짠 갈비탕이 있어요').picks[0].reason, '덜 짠 갈비탕이 있어요')
  assert.equal(check('골랐어요', '덜 짠 갈비탕이 있어요', 2).picks[0].reason, '')
  assert.match(check('덜 짠 곳이에요', '', 2).reply, /^말씀하신/)
  assert.equal(check('나트륨 수치는 자료가 없어요', '', 2).reply, '나트륨 수치는 자료가 없어요')
  assert.equal(check('안심식당 인증을 받은 곳이에요').reply, '안심식당 인증을 받은 곳이에요')
})

Deno.test('AI가 건강 질문이라고 표시하면 정해 둔 문구를 보낸다', () => {
  const list = [{ id: 1, store_name: '가', certs: '나트륨줄이기' }]
  const out = readAnswer({ topic: 'health', reply: '이 식당이 좋아요', picks: [{ id: 1, reason: '좋아요' }], suggestions: [] }, list)
  assert.match(out.reply, /의사나 약사/)
  assert.deepEqual(out.picks, [])
  assert.equal(readAnswer({ reply: '골랐어요', picks: [{ id: 1, reason: '덜 짜요' }] }, list).picks[0].reason, '덜 짜요')
})

Deno.test('병 이름만으로 나트륨줄이기 식당을 앞에 두지 않는다', () => {
  const list = [{ id: 1, store_name: '가', main_menu: '국수' }, { id: 2, store_name: '나', main_menu: '국수', certs: '나트륨줄이기' }]
  assert.equal(pickCandidates(list, [user('혈압이 있어요')])[0].id, 1)
  assert.equal(pickCandidates(list, [user('덜 짠 곳')])[0].id, 2)
})
