// 사장님 이야기에서 함께 쓰는 이름과 자동 확인
export const TOPICS = { save: '재료 아끼기', staff: '직원·노무', policy: '제도·지원', run: '장비·운영' }
export const STAFF = { solo: '혼자(가족)', small: '직원 1~4명', big: '직원 5명 이상' }
export const REASONS = {
  privacy: '손님이나 직원의 정보가 보여요', price: '가격을 맞추거나 불매를 하자고 해요', insult: '욕설, 차별, 거짓으로 누군가를 깎아내려요',
  rights: '내 글을 허락 없이 옮겼어요', ad: '광고예요', other: '다른 이유예요',
}

/** 고르지 않아도 되는 운영 방식: [이름, 물음, 답] */
export const STYLES = [
  ['price', '파는 방식', { value: '부담 없는 값에 많이', normal: '보통', premium: '정성 들여 제값' }],
  ['menu', '메뉴', { few: '한두 가지 전문', many: '여러 가지' }],
  ['serve', '손님은 주로', { hall: '매장', delivery: '배달', takeout: '포장' }],
  ['booking', '예약', { book: '예약 위주', walk: '바로 방문' }],
  ['shape', '가게 형태', { solo: '개인 가게', chain: '가맹점' }],
]
export const styleText = (me) => STYLES.map(([key, , names]) => names[me[key]]).filter(Boolean).join(' · ')

export const CHECKS = [
  '손님이나 직원을 알아볼 수 있는 내용이 없어요',
  '우리 가게의 원가나 가격 올릴 계획을 적지 않았어요',
  '대가를 받고 쓰는 글이면 그 사실을 적었어요',
]

// 아래 식은 supabase/sql/owner_talk.sql의 assert_talk_words, talk_hold와 글자까지 같아야 한다 (talk.test.js가 견준다)
/** 있으면 올릴 수 없다 */
export const CONTACT = [
  ['(^|[^0-9])0(1[016789]|2|[3-6][1-5]|70|50[0-9])[^0-9,]{0,3}[0-9]{3,4}[^0-9,]{0,3}[0-9]{4}([^0-9]|$)', '전화번호가 들어 있어요. 지우면 올릴 수 있어요.'],
  ['(^|[^0-9])[0-9]{6}[- ]?[1-4][0-9]{6}([^0-9]|$)', '주민등록번호로 보이는 숫자가 있어요. 지우면 올릴 수 있어요.'],
  ['(https?://|www\\.|open\\.kakao|[a-z0-9._-]+@[a-z0-9-]+\\.[a-z]{2,})', '바깥 주소와 이메일은 적을 수 없어요. 지우면 올릴 수 있어요.'],
]
/** 있으면 운영자가 확인한 뒤에 보인다 */
export const HOLD = [
  ['price', '(같이|함께|다들|모두|우리끼리|한꺼번에|똑같이).{0,20}(가격|값|배달비|할인|영업시간).{0,15}(올리|올려|올립|내리|내려|맞추|맞춰|맞춥|정하|정해|통일|인상)'],
  ['price', '(가격|값|배달비|할인|영업시간).{0,15}(같이|함께|똑같이|통일|맞추|맞춰|맞춥).{0,10}(올리|올려|올립|내리|내려|정하|정해|하자|해요|합시다|하죠|어때|어떨)'],
  ['boycott', '(불매|보이콧|거래하지 ?(말|맙)|거래를? ?끊자|납품 ?받지 ?(말|맙))'],
  ['people', '(블랙 ?리스트|진상 ?(손님)? ?(명단|목록)|(뽑|채용하|고용하)지 ?(마|말|맙))'],
]
export const HOLDS = {
  price: ['가격을 함께 정하자는 말로 보여요', '사장님끼리 가격을 맞추면 담합이 될 수 있어요.'],
  boycott: ['거래하지 말자는 말로 보여요', '여럿이 함께 거래를 끊자고 하면 법에 어긋날 수 있어요.'],
  people: ['손님이나 직원의 명단으로 보여요', '누구인지 알 수 있는 정보나, 뽑지 말라는 글은 법에 어긋날 수 있어요.'],
}

export const contactIn = (text) => CONTACT.find(([re]) => new RegExp(re, 'is').test(text))?.[1] ?? null
export const holdIn = (text) => HOLD.find(([, re]) => new RegExp(re, 's').test(text))?.[0] ?? null

/** 고른 조건에 맞는 글. 운영자 읽을거리는 어떤 가게를 골라도 함께 보인다 */
export const FILTERS = { all: '전체', alike: '나와 비슷한 가게', same_food: '같은 업종', near: '우리 지역' }
export const pickTalks = (posts, { filter, topic }) =>
  posts.filter((p) => (!topic || p.topic === topic) && (filter === 'all' || p.official || (p[filter] && !p.mine)))

export const whoText = (who) => (who ? [who.food, STAFF[who.staff]].join(' · ') : '')

/** 저장한 답에 맞는 알림 */
export const savedText = (what) => (status) => (status === 'held' ? '운영자가 확인한 뒤에 보여요.' : `${what} 올렸어요.`)
