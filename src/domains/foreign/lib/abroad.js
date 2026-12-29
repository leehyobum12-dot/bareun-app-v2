// domains/foreign/lib/abroad.js — 농림축산식품부와 한식진흥원이 지정한 해외 우수 한식당
//
// - 이름, 도시, 음식 종류만 둔다. 주소, 사진, 평점은 넣지 않고 누르면 지도 앱에서 이름으로 찾는다.
// - 유럽(프랑스, 영국)의 지정 식당은 넣지 않는다. 그곳 손님에게 서비스하면 유럽 개인정보법(GDPR)을 따라야 한다.
// - 근거: 농식품부 발표(2023-01-26, 2023-12-04), 2025-11-18 신규 7곳, 2026년 신규 9곳.
//   2026년 싱가포르 '이야기하나'와 홍콩 '주'는 영문 이름과 자리를 확인하지 못해 뺐다. 확인되면 더한다.
// - 지정이 바뀌거나 문을 닫으면 여기서 고친다.

/** 음식 종류. name은 화면 글자의 열쇠, dish는 그림 */
export const KINDS = {
  grill: { name: '고기구이', dish: 'meat' },
  course: { name: '한식 코스 요리', dish: 'rice' },
  modern: { name: '새롭게 풀어낸 한식', dish: 'salad' },
  gukbap: { name: '돼지국밥과 고기구이', dish: 'soup' },
  bibimbap: { name: '비빔밥', dish: 'rice' },
  dining: { name: '한식 요리', dish: 'soup' },
}

/** name은 화면 글자의 열쇠, place는 지도에서 찾을 때 붙이는 영어 이름, zones는 이 도시를 먼저 보여 줄 기기 시간대 */
export const CITIES = [
  { id: 'tokyo', name: '도쿄', place: 'Tokyo', zones: ['Asia/Tokyo'], stores: [
    { name: 'Yunke', kind: 'course' },
    { name: 'HASUO', kind: 'modern' },
  ] },
  { id: 'new-york', name: '뉴욕', place: 'New York', zones: [], stores: [
    { name: 'Jungsik', kind: 'course' },
    { name: 'Atomix', kind: 'course' },
    { name: 'Jua', kind: 'course' },
    { name: 'Soogil', kind: 'modern' },
    { name: 'COTE Korean Steakhouse', kind: 'grill' },
    { name: 'Yoon Haeundae Galbi', kind: 'grill' },
  ] },
  { id: 'los-angeles', name: '로스앤젤레스', place: 'Los Angeles', zones: ['America/Los_Angeles', 'America/Vancouver', 'America/Tijuana'], stores: [
    { name: 'Baroo', kind: 'course' },
    { name: 'Daedo Sikdang', kind: 'grill' },
    { name: 'Soowon Galbi', kind: 'grill' },
  ] },
  { id: 'singapore', name: '싱가포르', place: 'Singapore', zones: ['Asia/Singapore', 'Asia/Kuala_Lumpur'], stores: [
    { name: 'NAE:UM', kind: 'course' },
    { name: 'Seoul Restaurant', kind: 'grill' },
    { name: 'Um Yong Baek', kind: 'gukbap' },
    { name: 'SODENG Korean Restaurant', kind: 'grill' },
    { name: 'Kimchi Dining', kind: 'dining' },
  ] },
  { id: 'hong-kong', name: '홍콩', place: 'Hong Kong', zones: ['Asia/Hong_Kong', 'Asia/Macau', 'Asia/Shanghai', 'Asia/Taipei'], stores: [
    { name: 'Hansik Goo', kind: 'course' },
    { name: 'Arirang Korean Restaurant', kind: 'grill' },
  ] },
  { id: 'bangkok', name: '방콕', place: 'Bangkok', zones: ['Asia/Bangkok', 'Asia/Ho_Chi_Minh', 'Asia/Saigon'], stores: [
    { name: 'The Bibimbab ICONSIAM', kind: 'bibimbap' },
    { name: 'Banjoo Korean BBQ', kind: 'grill' },
  ] },
  { id: 'jakarta', name: '자카르타', place: 'Jakarta', zones: ['Asia/Jakarta'], stores: [
    { name: 'Cheongdam Garden', kind: 'grill' },
  ] },
]

const BY_LANGUAGE = { ja: 'tokyo', 'zh-CN': 'hong-kong', 'zh-TW': 'hong-kong', vi: 'bangkok' }
const byId = (id) => CITIES.find((c) => c.id === id)

/** 처음 보여 줄 도시. 고른 적이 있으면 그 도시, 아니면 기기의 시간대, 그다음 언어로 어림한다. 기기 밖으로 보내지 않는다 */
export const startCity = ({ saved, zone, language }) =>
  byId(saved) ?? CITIES.find((c) => c.zones.includes(zone)) ?? byId(BY_LANGUAGE[language]) ?? byId('new-york')

/** 구글 지도에서 이름으로 찾는 주소 (https://developers.google.com/maps/documentation/urls/get-started) */
export const mapUrl = (store, city) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${store.name} ${city.place}`)}`

/** 여행 전에 알아 두면 좋은 음식. name과 note는 화면 글자의 열쇠 */
export const DISHES = [
  { name: '비빔밥', dish: 'rice', note: '밥과 채소를 비벼 먹어요' },
  { name: '칼국수', dish: 'noodle', note: '따뜻한 국물 국수' },
  { name: '생선구이', dish: 'fish', note: '밥과 함께 나올 때가 많아요' },
  { name: '떡볶이', dish: 'snack', note: '매콤한 떡 요리' },
]
