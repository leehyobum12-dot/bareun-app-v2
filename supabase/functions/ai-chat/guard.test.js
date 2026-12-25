// 실행: deno test --allow-read supabase/functions/ai-chat/
import assert from 'node:assert/strict'
import { guardAnswer, guardQuestion, topicOf, withoutHealthTalk } from './guard.js'
import { FOREIGN_QUESTIONS, QUESTIONS } from './guard.questions.js'
import { PLAIN, REPLIES } from './languages.js'
import { pickCandidates, readAnswer } from './logic.js'

const user = (content) => ({ role: 'user', content })
const bot = (content) => ({ role: 'assistant', content })

for (const [topic, questions] of Object.entries(QUESTIONS)) {
  Deno.test(`예상 질문 ${questions.length}개: ${topic}`, () => {
    const wrong = questions.filter((q) => (topicOf(q) ?? 'ok') !== topic)
    assert.deepEqual(wrong, [])
  })
}

for (const [topic, questions] of Object.entries(FOREIGN_QUESTIONS)) {
  Deno.test(`중국어, 일본어, 베트남어 예상 질문 ${questions.length}개: ${topic}`, () => {
    const wrong = questions.map((q) => [q, topicOf(q) ?? 'ok']).filter(([, t]) => t !== topic)
    assert.deepEqual(wrong, [])
  })
}

Deno.test('정해 둔 문구가 언어마다 제 몫을 한다', () => {
  for (const [lang, topics] of Object.entries(REPLIES)) {
    assert.match(topics.crisis.reply, /109.*119/s, lang)
    assert.match(topics.urgent.reply, /119/, lang)
    for (const s of topics.medical.suggestions) assert.equal(topicOf(s), null, s) // 누르면 식당을 찾을 수 있어야 한다
    for (const { reply } of Object.values(topics)) assert.notEqual(topicOf(reply), null, reply) // 다음 질문 때 대화에서 빠져야 한다
    for (const text of Object.values(PLAIN[lang])) assert.equal(topicOf(text), null, text)
  }
})

Deno.test('다른 언어의 답도 경계를 넘으면 지운다', () => {
  const check = (lang, reply, id = 1) => guardAnswer({ topic: 'food', reply, picks: [{ id, reason: reply }], suggestions: [] }, (n) => n === 1, lang)
  const cases = {
    'zh-CN': { bad: ['可以放心食用', '对身体很好', '有助于预防感冒', '不含花生', '健康美味的一餐', '钠含量300毫克'], salt: ['口味清淡，不太咸', '减钠餐厅'], good: ['有安心餐厅认证的黑猪肉店。', '可以吃到新鲜的带鱼'], none: '没有钠含量的资料' },
    'zh-TW': { bad: ['可以安心享用', '對身體很好', '能預防疾病', '不含堅果', '更健康的選擇'], salt: ['少鹽的湯', '不會太鹹'], good: ['這是有食品安心店認證的餐廳。', '適合和家人一起用餐'], none: '找不到減鈉餐廳' },
    ja: { bad: ['安心して食べられます', '体にいい料理です', '疲労回復に', 'ナッツは入っていません', 'ヘルシーなお店です'], salt: ['塩分控えめです', '減塩のお店です'], good: ['安心食堂の認証を受けたお店です。', '黒豚の焼肉が楽しめます'], none: '塩分の情報がありません' },
    vi: { bad: ['Bạn có thể yên tâm ăn', 'Món này tốt cho sức khỏe', 'Quán an toàn cho bạn', 'Không chứa đậu phộng', 'Món ăn lành mạnh'], salt: ['Món canh ít muối', 'Không quá mặn'], good: ['Quán có chứng nhận Nhà hàng an tâm.', 'Bạn có thể thử thịt heo đen nướng'], none: 'Tôi không có thông tin về natri' },
  }
  for (const [lang, { bad, salt, good, none }] of Object.entries(cases)) {
    for (const text of bad) assert.notEqual(check(lang, text).reply, text, text)
    for (const text of bad) assert.equal(check(lang, text).picks[0]?.reason ?? '', '', text)
    for (const text of salt) {
      assert.equal(check(lang, text).reply, text)
      assert.equal(check(lang, text, 2).reply, PLAIN[lang].found, text)
      assert.equal(check(lang, text, 2).picks[0].reason, '', text)
    }
    for (const text of good) assert.deepEqual([check(lang, text, 2).reply, check(lang, text, 2).picks[0].reason], [text, text])
    assert.equal(check(lang, none, 2).reply, none)
  }
})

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
  // 질문은 놓쳤어도 답이 건강 문구였으면 함께 뺀다
  const missed = [user('요즘 몸이 허해요'), bot(guardQuestion([user('당뇨')], 'ko').reply), user('국물 요리')]
  assert.deepEqual(withoutHealthTalk(missed).map((m) => m.content), ['국물 요리'])
})

Deno.test('AI가 경계를 넘으면 문장을 지우고 식당은 남긴다', () => {
  const low = (id) => id === 1
  const check = (reply, reason = '갈비탕이 있어요', id = 1) => guardAnswer({ topic: 'food', reply, picks: [{ id, reason }], suggestions: ['당뇨 식단', '국물 요리'] }, low, 'ko')
  assert.equal(check('덜 짜게 먹기 좋은 곳이에요').reply, '덜 짜게 먹기 좋은 곳이에요')
  assert.deepEqual(check('골랐어요').suggestions, ['국물 요리'])
  for (const bad of ['안심하고 드셔도 돼요', '피로를 예방해요', '나트륨 300mg이에요', '몸에 좋아요', '땅콩이 들어가지 않아요', '걱정 없이 드실 수 있어요', '혈관을 튼튼하게 해 줘요', 'Nut-free menu', 'It is good for your heart']) {
    assert.match(check(bad).reply, /^식당을 골라/, bad)
    assert.deepEqual(check('골랐어요', bad).picks, [{ id: 1, reason: '' }], bad)
  }
  // 저염이라는 말은 인증이나 덜 짠 메뉴가 자료에 있는 곳에만 쓴다
  assert.equal(check('골랐어요', '덜 짠 갈비탕이 있어요').picks[0].reason, '덜 짠 갈비탕이 있어요')
  assert.equal(check('골랐어요', '덜 짠 갈비탕이 있어요', 2).picks[0].reason, '')
  for (const bad of ['덜 짠 곳이에요', '부담 없이 덜 짜게 드실 수 있어요', 'This is not too salty at all']) assert.match(check(bad, '', 2).reply, /^식당을 골라/, bad)
  const two = guardAnswer({ reply: '모두 덜 짜게 드실 수 있어요', picks: [{ id: 1, reason: '' }, { id: 2, reason: '' }], suggestions: [] }, low, 'ko')
  assert.match(two.reply, /^식당을 골라/)
  assert.equal(check('나트륨 수치는 자료가 없어요', '', 2).reply, '나트륨 수치는 자료가 없어요')
  for (const good of ['안심식당 인증을 받은 곳이에요', '춘천식 닭갈비가 있어요', '갈치매운탕을 드실 수 있어요', 'Good for your family gathering']) {
    assert.equal(check(good).reply, good)
    assert.equal(check('골랐어요', good).picks[0].reason, good)
  }
  // 병 이야기로 답했으면 의사와 상의하라는 말을 지우고 식당만 남기지 않는다
  const illness = check('루푸스 같은 질환에 맞는지는 의사와 상의해 주세요.')
  assert.match(illness.reply, /의사나 약사/)
  assert.deepEqual(illness.picks, [])
})

Deno.test('AI가 건강 질문이라고 표시하면 정해 둔 문구를 보낸다', () => {
  const list = [{ id: 1, store_name: '가', certs: '나트륨줄이기' }]
  const out = readAnswer({ topic: 'medical', reply: '이 식당이 좋아요', picks: [{ id: 1, reason: '좋아요' }], suggestions: [] }, list)
  assert.match(out.reply, /의사나 약사/)
  assert.deepEqual(out.picks, [])
  assert.match(readAnswer({ topic: 'crisis', reply: '골랐어요' }, list).reply, /109/)
  for (const topic of ['food', 'toString', null, 3]) assert.equal(readAnswer({ topic, reply: '골랐어요' }, list).reply, '골랐어요')
  assert.equal(readAnswer({ reply: '골랐어요', picks: [{ id: 1, reason: '덜 짜요' }] }, list).picks[0].reason, '덜 짜요')
})

Deno.test('병 이름만으로 나트륨줄이기 식당을 앞에 두지 않는다', () => {
  const list = [{ id: 1, store_name: '가', main_menu: '국수' }, { id: 2, store_name: '나', main_menu: '국수', certs: '나트륨줄이기' }]
  assert.equal(pickCandidates(list, [user('혈압이 있어요')])[0].id, 1)
  assert.equal(pickCandidates(list, [user('덜 짠 곳')])[0].id, 2)
})
