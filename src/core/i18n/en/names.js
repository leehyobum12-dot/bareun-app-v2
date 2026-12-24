// 식당, 메뉴, 동네, 지도 이름을 영어로 바꾼다.
// 식당 이름은 간판과 짝을 맞출 수 있게 뜻을 옮기지 않고 소리 나는 대로 적는다. 체인점은 그 회사가 쓰는 영어 이름으로 적는다.
import { capital, romanize } from './romanize.js'

const words = (text) => text.trim().split(/\s+/)
const memo = (fn) => {
  const known = new Map()
  return (key) => {
    if (!known.has(key)) known.set(key, fn(key))
    return known.get(key)
  }
}

/* ── 동네 ── */

const UNITS = { 시: 'si', 군: 'gun', 구: 'gu', 읍: 'eup', 면: 'myeon', 동: 'dong', 리: 'ri' }
const AREAS = { '전체 지역': 'All areas', '전체 동네': 'All neighborhoods', 연동: 'Yeon-dong', 전남광주: 'Jeonnam-Gwangju', 세종특별자치시: 'Sejong' }

/** 애월읍 Aewol-eup, 하귀2리 Hagwi 2-ri */
export const placeName = memo((name) => {
  if (!name) return ''
  if (AREAS[name]) return AREAS[name]
  if (/\s/.test(name)) return words(name).map(placeName).join(' ')
  const [, base, no, unit] = name.match(/^([가-힣]+?)(\d*)([시군구읍면동리])$/) ?? []
  return base ? `${capital(romanize(base))}${no && ` ${no}`}-${UNITS[unit]}` : capital(romanize(name))
})

/* ── 식당 이름 ── */

// 앞에서부터 찾는다. 긴 이름을 먼저 적는다
const BRANDS = Object.entries({
  교촌치킨: 'Kyochon Chicken', 'BBQ치킨': 'BBQ Chicken', '비비큐(BBQ)': 'BBQ Chicken', '비비큐(bbq)': 'BBQ Chicken', 비비큐치킨: 'BBQ Chicken', 비비큐: 'BBQ Chicken',
  BHC비에이치씨: 'bhc Chicken', BHC치킨: 'bhc Chicken', BHC: 'bhc Chicken', 비에이치씨치킨: 'bhc Chicken', 비에이치씨: 'bhc Chicken',
  '60계치킨': '60 Chicken', '60계': '60 Chicken', 푸라닭: 'Puradak Chicken', 자담치킨: 'Jadam Chicken', 네네치킨: 'Nene Chicken', 노랑통닭: 'Norang Tongdak',
  페리카나치킨: 'Pelicana Chicken', 멕시카나치킨: 'Mexicana Chicken', 호식이두마리치킨: 'Hosigi Two Chickens',
  스타벅스: 'Starbucks', 투썸플레이스: 'A Twosome Place', 파스쿠찌: 'Caffè Pascucci', 컴포즈커피: 'Compose Coffee', 메가엠지씨커피: 'Mega MGC Coffee', 빽다방: "Paik's Coffee", 이디야커피: 'Ediya Coffee', 폴바셋: 'Paul Bassett', 에이바우트: 'A’BOUT Coffee',
  써브웨이: 'Subway', 맘스터치: "Mom's Touch", 롯데리아: 'Lotteria', '한국맥도날드(유)': "McDonald's", 맥도날드: "McDonald's", 케이에프씨: 'KFC', 프랭크버거: 'Frank Burger', 퀴즈노스서브: 'Quiznos', 던킨: 'Dunkin’',
  도미노피자: "Domino's Pizza", 피자헛: 'Pizza Hut', 피자알볼로: 'Pizza Alvolo', 빽보이피자: 'Paik Boy Pizza', 청년피자: 'Youth Pizza',
  본죽앤비빔밥: 'Bonjuk & Bibimbap', 본죽엔비빔밥: 'Bonjuk & Bibimbap', '본죽&비빔밥': 'Bonjuk & Bibimbap', 본죽: 'Bonjuk', 본도시락: 'Bon Dosirak', 한솥도시락: 'Hansot', 한솥: 'Hansot',
  '(유)아웃백스테이크하우스코리아': 'Outback Steakhouse', '씨제이푸드빌 빕스': 'VIPS', 하이디라오: 'Haidilao', 켄싱턴애슐리: 'Kensington Ashley', 신라스테이: 'Shilla Stay', 라라코스트: 'Lacoast', 포베이: 'Pho Bay', 스시무사: 'Sushi Musa',
}).sort(([a], [b]) => b.length - a.length)

// 이름을 띄어 적을 자리를 찾는 낱말. 값이 있으면 그 말로, 없으면 소리 나는 대로 적는다
const PLACE_WORDS = '제주 제주도 서귀포 서귀 중문 성산 성산포 성산일출봉 애월 한림 함덕 협재 모슬포 대정 표선 남원 세화 월정리 곽지 금능 김녕 하귀 외도 노형 연동 아라 오라 삼화 삼양 화북 이도 일도 삼도 용담 도두 건입 강정 동홍 서홍 신서귀포 신제주 사계 산방산 한라산 한라 탐라 영어교육도시 혁신도시 신시가지 쇠소깍 색달 대포 봉개 이호 이호테우 저지 화순 신화월드 우도 추자 추자도 동문 서사라 연북로 법환 토평 도남 광양 탑동 구좌 조천 성읍 가시리 송악산 섭지 효돈 월평 도련 인제 이도이동'.split(' ')
const NAME_WORDS = {
  ...Object.fromEntries(`식당 횟집 가든 회관 밥상 밥집 고깃집 국수 해장국 흑돼지 설렁탕 국밥 순대국 순대국밥 칼국수 갈비 숯불갈비 돼지갈비 족발 보쌈 찜닭 닭갈비 닭강정 치킨 통닭 아구찜 아귀찜 갈치 갈치조림 전복 보말 보말칼국수 고기국수 몸국 냉면 밀면 막국수 짬뽕 짜장 반점 쌈밥 돌솥밥 뚝배기 해물뚝배기 해물탕 감자탕 뼈다귀탕 뼈다귀 삼계탕 오리 장어 민물장어 곱창 막창 구이 숯불 숯불구이 화로구이 두루치기 물회 초밥 스시 돈까스 우동 샤브 샤브샤브 순두부 콩나물국밥 김치찌개 추어탕 동태탕 코다리 낙지 쭈꾸미 떡볶이 김밥 라멘 마라탕 뷔페 포차 주막 부엌 식탁 마을 농원 목장 바다 해녀 어부 어촌 할망 하르방 돌하르방 고집 명가 본가 원조 토종닭 정육식당 식육식당 회센타 수산 한우 말고기 김명자 은희네 순희네 삼춘네 미향 미풍 모이세 명륜진사 산방식당 흑돈 돈가 돔베 고기 돼지 고등어회 고등어쌈밥 통갈치 직화 전문점 음식점 토속 향토 굴국밥 곰탕 나주곰탕 족탕 순대 백반 정식`.split(' ').map((w) => [w, null])),
  카페: 'Cafe', 커피: 'Coffee', 호텔: 'Hotel', 리조트: 'Resort', 라운지: 'Lounge', 레스토랑: 'Restaurant', 다이닝: 'Dining', 피자: 'Pizza', 파스타: 'Pasta', 버거: 'Burger', 스테이크하우스: 'Steakhouse', 스테이크: 'Steak', 키친: 'Kitchen', 테이블: 'Table', 하우스: 'House', 타운: 'Town', 차이나타운: 'Chinatown', 그릴: 'Grill', 클럽하우스: 'Clubhouse', 테라스: 'Terrace', 스카이힐: 'Skyhill', 롯데: 'Lotte',
  앤: '&', 시청: 'City Hall', 도청: 'Provincial Hall', 공항: 'Airport', 국제공항: 'International Airport', 해안도로: 'Coastal Road', 해수욕장: 'Beach', 드림타워: 'Dream Tower', 월드컵: 'World Cup', 광장: 'Plaza', 중앙: 'Jungang', 소노캄: 'Sono Calm', 소노벨: 'Sono Belle', 신화월드: 'Shinhwa World', 하젠: 'Hazen', 라면: 'Ramyeon', 라이브러리: 'Library',
  본점: 'Main Branch', 오리엔탈: 'Oriental', 그랜드조선: 'Grand Josun', 이태리: 'Italy', 아일랜드: 'Island', 미스터: 'Mr.', 디티: 'DT', 한라대: 'Halla Univ.', 신화테마파크: 'Shinhwa Theme Park', 경기장: 'Stadium', 운동장: 'Stadium', 아이스크림: 'Ice Cream', 샤브올데이: 'Shabu All Day', 트럭: 'Truck', 블루: 'Blue', 카우보이: 'Cowboy', 클라우드: 'Cloud', 차이나: 'China', 메디: 'Medi', 스토리: 'Story', 크랩: 'Crab', 라멘앤이자카야: 'Ramen & Izakaya', 이자카야: 'Izakaya', 비스트로: 'Bistro',
}
const COST = new Map([...Object.keys(NAME_WORDS).map((w) => [w, w.length > 2 ? 0.1 : 0.4]), ...PLACE_WORDS.map((w) => [w, 0.1])])
const LONGEST = Math.max(...[...COST.keys()].map((w) => w.length))

/** 붙여 쓴 한글 이름을 낱말로 나눈다. 모르는 말은 잘게 쪼개지 않는다 */
function split(text) {
  const best = [{ cost: 0, parts: [] }]
  for (let end = 1; end <= text.length; end++) {
    for (let start = 0; start < end; start++) {
      const word = text.slice(start, end)
      const cost = best[start].cost + ((word.length <= LONGEST && COST.get(word)) || (word.length === 1 ? 4 : 2 + word.length / 4))
      if (!best[end] || cost < best[end].cost) best[end] = { cost, parts: [...best[start].parts, word] }
    }
  }
  return best[text.length].parts
}
const say = (word) => NAME_WORDS[word] ?? capital(romanize(word))

/** 이름의 한 덩이를 [한국어, 영어] 짝으로. 숫자와 영문은 그대로 둔다 */
function pairs(chunk) {
  return (chunk.match(/\d+(?:시간|시|분|호|가(?=[^가-힣]|감|$))|[가-힣]+|[^가-힣]+?(?=\d+[시분호가]|[가-힣]|$)/g) ?? []).flatMap((run) => {
    const [, no, unit] = run.match(/^(\d+)([가-힣]+)$/) ?? []
    if (unit) return [[run, unit === '호' ? `No. ${no}` : run === '24시' ? '24-Hour' : `${no}-${romanize(unit)}`]]
    return /[가-힣]/.test(run) ? split(run).map((w) => [w, say(w)]) : [[run, run]]
  })
}

const BRANCH = /^(.*?)(본점|직영점|점)$/
const NOT_BRANCH = /(음식점|전문점|백화점|편의점|반점|합점)$/
/** '중문점'은 Jungmun Branch */
function branch(chunk) {
  const [, where, kind] = (!NOT_BRANCH.test(chunk) && chunk.match(BRANCH)) || []
  if (where === undefined || (kind === '점' && where.length < 2)) return pairs(chunk)
  return [...pairs(where), [kind, kind === '본점' ? 'Main Branch' : 'Branch']]
}

/** 식당 이름을 낱말마다 [한국어, 영어]로. 검색할 때도 쓴다 */
const storeWords = memo((name) => {
  let rest = name.replace(/^(\(주\)|㈜|주식회사)\s*/, '')
  const brand = BRANDS.find(([ko]) => rest.startsWith(ko))
  if (brand) rest = rest.slice(brand[0].length)
  return [...(brand ? [brand] : []), ...words(rest).filter(Boolean).flatMap(branch)]
})

export const storeName = memo((name) => {
  if (!name) return ''
  if (!/[가-힣]/.test(name)) return name
  const [, own] = name.match(/^[가-힣\s]+\(\s*([A-Za-z][^()가-힣]{3,})\)$/) ?? [] // 랜딩 다이닝(Landing Dining)
  if (own && !BRANDS.some(([ko]) => name.startsWith(ko))) return own.trim()
  return storeWords(name).map(([, en]) => en).join(' ').replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ ([),.!?])/g, '$1').trim()
})

/* ── 메뉴와 업종 ── */

const FOODS = {
  // 재료
  흑돼지: 'Black Pork', 흑돈: 'Black Pork', 백돼지: 'Pork', 돼지: 'Pork', 돼지고기: 'Pork', 한우: 'Hanwoo Beef', 소고기: 'Beef', 쇠고기: 'Beef', 소: 'Beef', 닭: 'Chicken', 토종닭: 'Free-Range Chicken', 오리: 'Duck', 양: 'Lamb', 양고기: 'Lamb', 말고기: 'Horse Meat', 말: 'Horse Meat', 생고기: 'Fresh Meat', 흑염소: 'Black Goat',
  갈치: 'Cutlassfish', 통갈치: 'Whole Cutlassfish', 순살갈치: 'Boneless Cutlassfish', 고등어: 'Mackerel', 옥돔: 'Tilefish', 우럭: 'Rockfish', 고등어우럭양념: 'Seasoned Mackerel & Rockfish', 돔: 'Sea Bream', 광어: 'Flounder', 방어: 'Yellowtail', 참치: 'Tuna', 연어: 'Salmon', 코다리: 'Half-Dried Pollock', 동태: 'Pollock', 황태: 'Dried Pollock', 아구: 'Monkfish', 아귀: 'Monkfish', 객주리: 'Filefish', 자리: 'Damselfish', 멸치: 'Anchovy', 복어: 'Pufferfish', 생선: 'Fish', 활어: 'Live Fish', 참돔: 'Red Sea Bream', 간재미: 'Skate',
  장어: 'Eel', 민물장어: 'Freshwater Eel', 바다장어: 'Sea Eel', 아나고: 'Conger Eel', 낙지: 'Octopus', 문어: 'Octopus', 돌문어: 'Rock Octopus', 쭈꾸미: 'Baby Octopus', 오징어: 'Squid', 한치: 'Cuttlefish', 전복: 'Abalone', 보말: 'Sea Snail', 소라: 'Conch', 뿔소라: 'Horned Conch', 성게: 'Sea Urchin', 멍게: 'Sea Squirt', 굴: 'Oyster', 조개: 'Clam', 바지락: 'Clam', 꼬막: 'Cockle', 해물: 'Seafood', 해산물: 'Seafood', 딱새우: 'Red-Banded Lobster', 새우: 'Shrimp', 게: 'Crab', 매생이: 'Seaweed', 미역: 'Seaweed',
  김치: 'Kimchi', 된장: 'Soybean Paste', 두부: 'Tofu', 순두부: 'Soft Tofu', 버섯: 'Mushroom', 야채: 'Vegetable', 산채: 'Wild Greens', 고사리: 'Bracken', 콩나물: 'Bean Sprout', 우거지: 'Napa Cabbage', 들깨: 'Perilla Seed', 뜰깨: 'Perilla Seed', 녹두: 'Mung Bean', 메밀: 'Buckwheat', 보리: 'Barley', 감자: 'Potato', 옹심이: 'Potato Dumpling', 곤드레: 'Thistle Greens', 연잎: 'Lotus Leaf', 마늘: 'Garlic', 마농: 'Garlic', 치즈: 'Cheese', 떡: 'Rice Cake', 계란: 'Egg', 팥: 'Red Bean', 열무: 'Young Radish', 옻: 'Lacquer Tree', 누룽지: 'Scorched Rice', 굴비: 'Dried Croaker', 보리굴비: 'Dried Croaker', 고추장: 'Chili Paste', 인삼: 'Ginseng',
  // 부위
  갈비: 'Ribs', 생갈비: 'Fresh Ribs', 양념갈비: 'Marinated Ribs', 돼지갈비: 'Pork Ribs', 소갈비: 'Beef Ribs', 양갈비: 'Lamb Chops', 양등심: 'Lamb Loin', 등갈비: 'Back Ribs', 쪽갈비: 'Back Ribs', 떡갈비: 'Short Rib Patties', 갈비살: 'Rib Meat', 소갈비살: 'Beef Rib Meat', 삼겹살: 'Pork Belly', 삼겹: 'Pork Belly', 우삼겹: 'Beef Belly', 대패삼겹살: 'Thin Pork Belly', 숙성대패: 'Aged Thin Pork', 오겹살: 'Skin-On Pork Belly', 오겹: 'Skin-On Pork Belly', 목살: 'Pork Neck', 항정살: 'Pork Jowl', 갈매기살: 'Pork Skirt', 갈매기: 'Pork Skirt', 근고기: 'Thick-Cut Pork', 뒷고기: 'Pork Off-Cuts', 돈마호크: 'Pork Tomahawk', 꽃등심: 'Ribeye', 꽃갈비살: 'Marbled Rib Meat', 등심: 'Sirloin', 안창살: 'Beef Skirt', 차돌박이: 'Beef Brisket', 차돌: 'Beef Brisket', 특수부위: 'Special Cuts', 육회: 'Beef Tartare', 껍데기: 'Pork Skin', 오돌뼈: 'Pork Cartilage', 곱창: 'Intestines', 소곱창: 'Beef Intestines', 막창: 'Grilled Tripe', 소막창: 'Beef Tripe', 돼지막창: 'Pork Tripe', 대창: 'Large Intestines', 소머리: 'Ox Head', 뼈다귀: 'Pork Bone', 뼈: 'Pork Bone', 선지: 'Ox Blood',
  돼지양념갈비: 'Marinated Pork Ribs', 양념돼지갈비: 'Marinated Pork Ribs', 쌈: 'Leafy Wraps', 사태: 'Beef Shank', 늑간살: 'Rib Finger Meat',
  // 앞에 붙는 말
  생: 'Fresh', 왕: 'King-Size', 매운: 'Spicy', 얼큰: 'Spicy', 양념: 'Marinated', 숙성: 'Aged', 모둠: 'Assorted', 모듬: 'Assorted', 숯불: 'Charcoal-Grilled', 가마솥: 'Cauldron', 가마솥흑돼지: 'Cauldron Black Pork', 솥뚜껑: 'Iron Lid', 수제: 'Handmade', 비빔: 'Spicy Mixed', 물: 'Cold Broth', 토종: 'Free-Range', 영양: 'Hearty', 제주: 'Jeju', 반반: 'Half & Half', 순살: 'Boneless', 화덕: 'Wood-Fired', 철판: 'Hot Plate',
  // 통째로 옮기는 이름
  활어회: 'Raw Fish', 활어: 'Live Fish', 생선회: 'Raw Fish', 고등어회: 'Raw Mackerel', 갈치회: 'Raw Cutlassfish', 참치회: 'Tuna Sashimi', 연어회: 'Salmon Sashimi', 모둠회: 'Assorted Raw Fish', 회: 'Raw Fish', 물회: 'Cold Raw Fish Soup', 회덮밥: 'Raw Fish Rice Bowl', 사시미: 'Sashimi', 초밥: 'Sushi', 소바: 'Soba', 우동: 'Udon', 라면: 'Ramyeon', 라멘: 'Ramen', 돈가스: 'Pork Cutlet', 돈까스: 'Pork Cutlet', 돈카츠: 'Pork Cutlet', 카레: 'Curry', 덮밥: 'Rice Bowl', 일식덮밥: 'Japanese Rice Bowl', 튀김: 'Fried Food',
  해장국: 'Hangover Soup', 뼈다귀해장국: 'Pork Bone Hangover Soup', 감자탕: 'Pork Bone & Potato Stew', 뼈감탕: 'Pork Bone & Potato Stew', 설렁탕: 'Ox Bone Soup', 곰탕: 'Beef Bone Soup', 꼬리곰탕: 'Oxtail Soup', 갈비탕: 'Short Rib Soup', 도가니탕: 'Ox Knee Soup', 내장탕: 'Tripe Soup', 족탕: 'Ox Foot Soup', 육개장: 'Spicy Beef Soup', 닭육개장: 'Spicy Chicken Soup', 고사리육개장: 'Jeju Bracken & Pork Soup', 삼계탕: 'Ginseng Chicken Soup', 백숙: 'Whole Chicken Soup', 매운탕: 'Spicy Fish Stew', 지리탕: 'Clear Fish Soup', 돔지리: 'Clear Sea Bream Soup', 추어탕: 'Loach Soup', 해물탕: 'Spicy Seafood Stew', 초계탕: 'Chilled Chicken Soup', 순대: 'Korean Sausage', 순대국: 'Korean Sausage Soup', 순댕이국밥: 'Korean Sausage Soup with Rice', 몸국: 'Jeju Seaweed & Pork Soup', 접짝뼈국: 'Jeju Pork Rib Soup', 갱이죽: 'Jeju Crab Porridge', 부대찌개: 'Army Stew', 청국장: 'Strong Soybean Stew', 해신탕: 'Seafood & Chicken Soup', 국밥: 'Soup with Rice', 떡만두국: 'Rice Cake & Dumpling Soup',
  냉면: 'Cold Noodles', 물냉면: 'Cold Noodles in Broth', 밀면: 'Cold Wheat Noodles', 막국수: 'Buckwheat Noodles', 칼국수: 'Knife-Cut Noodles', 칼제비: 'Knife-Cut Noodles & Dough Flakes', 수제비: 'Dough Flake Soup', 고기국수: 'Jeju Pork Noodle Soup', 비빔국수: 'Spicy Mixed Noodles', 국수: 'Noodles', 쌀국수: 'Rice Noodle Soup', 짜장면: 'Black Bean Noodles', 짜장: 'Black Bean Noodles', 간짜장: 'Dry Black Bean Noodles', 짬뽕: 'Spicy Seafood Noodles', 짬뽕탕: 'Spicy Seafood Soup', 탕수육: 'Sweet & Sour Pork', 우육면: 'Beef Noodle Soup', 탄탄면: 'Dandan Noodles', 딤섬: 'Dim Sum', 마라탕: 'Malatang', 만두: 'Dumplings', 중화식: 'Chinese Food',
  비빔밥: 'Bibimbap', 돌솥밥: 'Stone Pot Rice', 솥밥: 'Pot Rice', 쌈밥: 'Rice with Leafy Wraps', 보리밥: 'Barley Rice', 정식: 'Set Meal', 한정식: 'Korean Full-Course Meal', 백반: 'Home-Style Meal', 김밥: 'Gimbap', 떡볶이: 'Spicy Rice Cakes', 파전: 'Green Onion Pancake', 죽: 'Rice Porridge', 두루치기: 'Spicy Stir-Fried Pork', 주물럭: 'Marinated Grilled Meat', 제육볶음: 'Spicy Stir-Fried Pork', 불고기: 'Bulgogi', 소불고기: 'Beef Bulgogi', 뚝배기: 'Hot Pot Stew', 뚝배기불고기: 'Hot Pot Bulgogi', 돔베고기: 'Jeju Sliced Boiled Pork', 돔베: 'Jeju Sliced Boiled Pork', 수육: 'Boiled Pork Slices', 보쌈: 'Boiled Pork Wraps', 족발: "Braised Pig's Feet", 샤브샤브: 'Shabu-Shabu', 샤브: 'Shabu-Shabu', 간장게장: 'Soy-Marinated Crab', 계란찜: 'Steamed Egg', 닭발: 'Chicken Feet', 닭도리탕: 'Spicy Braised Chicken', 닭볶음탕: 'Spicy Braised Chicken', 숙회: 'Parboiled Slices', 갈치요리: 'Cutlassfish Dishes', 보일링크랩: 'Seafood Boil',
  치킨: 'Fried Chicken', 후라이드치킨: 'Fried Chicken', 파닭: 'Green Onion Chicken', 피자: 'Pizza', 파스타: 'Pasta', 스파게티: 'Spaghetti', 리조또: 'Risotto', 필라프: 'Pilaf', 스테이크: 'Steak', 브런치: 'Brunch', 버거: 'Burger', 수제버거: 'Handmade Burgers', 디저트: 'Dessert', 음료: 'Drinks', 주류: 'Alcohol', 와인: 'Wine', 생맥주: 'Draft Beer', 뷔페: 'Buffet', 조식: 'Breakfast', 코스: 'Course', 세트: 'Set', 요리: 'Dishes', 고기: 'Meat', 찜: 'Braised Dishes', 구이: 'Grilled Dishes', 조림: 'Braised Fish', 탕: 'Soup', 커피: 'Coffee',
  나시고랭: 'Nasi Goreng', 미고랭: 'Mie Goreng', 똠양꿍: 'Tom Yum Goong', 분짜: 'Bun Cha', 북경오리구이: 'Peking Duck', 스파게티면: 'Spaghetti', 오마카세: 'Omakase', 씨푸드: 'Seafood', 씨푸드오마카세: 'Seafood Omakase', 육전: 'Beef Pancake', 메밀국수: 'Buckwheat Noodles', 샌드위치: 'Sandwich', 카이센동: 'Seafood Rice Bowl', 콩국수: 'Cold Soy Milk Noodles', 오향족발: "Five-Spice Pig's Feet", 불족발: "Spicy Pig's Feet", 냉채족발: "Chilled Pig's Feet", 장조림: 'Soy-Braised Beef', 김치찜: 'Braised Kimchi & Pork', 콩나물국밥: 'Bean Sprout Soup with Rice', 순두부찌개: 'Soft Tofu Stew', 소머리국밥: 'Ox Head Soup with Rice', 소금구이: 'Salt-Grilled Meat', 숯불소금구이: 'Charcoal Salt-Grilled Meat', 찌개류: 'Stews', 라면류: 'Ramyeon', 식사류: 'Meals', 튀김류: 'Fried Food', 무한리필: 'All You Can Eat', 간식: 'Snacks', 단품: 'Single Dishes', 및: '&', '일품요리': 'Special Dishes',
  호텔: 'Hotel', 다이닝: 'Dining', 캐주얼: 'Casual', 이탈리안: 'Italian', 프렌치: 'French', 차이니스: 'Chinese', 파인다이닝: 'Fine Dining', 레스토랑: 'Restaurant', 라운지: 'Lounge', 바: 'Bar', 라이브: 'Live', 프리미엄: 'Premium', 델리: 'Deli', 핫델리: 'Hot Deli', 비스트로: 'Bistro', 클럽하우스: 'Clubhouse', 리조트: 'Resort', 스타트하우스: 'Starthouse', 테라스: 'Terrace', 해비치: 'Haevichi', 신화월드: 'Shinhwa World', 신화테라스: 'Shinhwa Terrace', 랜딩: 'Landing', 그랜드조선: 'Grand Josun', 켄싱턴리조트: 'Kensington Resort', 파르나스호텔: 'Parnas Hotel', 포도호텔: 'Podo Hotel', 콘페티: 'Confetti', 롯데스카이힐CC: 'Lotte Skyhill CC', 소노캄: 'Sono Calm', 윙클스: "Wingcle's", 피자리아: 'Pizzeria', 향토: 'Local', 한식: 'Korean', 일식: 'Japanese', 양식: 'Western', 분식: 'Korean Snacks', 식품: 'Food', 즉석조리식품: 'Ready-to-Eat Food', 다이닝룸: 'Dining Room', 하노루: 'Hanoru', 밀리우: 'Milieu', 아리아: 'Aria', 루브리카: 'Rubrica', 더플레이스: 'The Place', 제주선: 'Jejuseon', 블랙: 'Black', 더: 'The',
  // 브랜드 메뉴
  황금올리브치킨: 'Golden Olive Chicken', '자메이카 통다리구이': 'Jamaican Grilled Chicken Leg', 교촌허니콤보: 'Kyochon Honey Combo', 교촌오리지날: 'Kyochon Original', 교촌레드: 'Kyochon Red', 교촌시그니처: 'Kyochon Signature', 뿌링클: 'Bburinkle', 맛초킹: 'Matcho King', 골드킹: 'Gold King', '맥도날드 빅맥': "McDonald's Big Mac", '1955 버거': '1955 Burger', '맥스파이시 상하이버거': 'McSpicy Shanghai Burger', '60계 간지치킨': '60 Chicken Ganji Chicken', 고추치킨: 'Chili Chicken', 크크크치킨: 'Kkk Chicken', '푸라닭 블랙알리오': 'Puradak Black Aglio', 고추마요치킨: 'Chili Mayo Chicken', '이탈리안 비엠티': 'Italian B.M.T.', 에그마요: 'Egg Mayo', 쉬림프: 'Shrimp', 스텔라떡볶이: 'Stella Spicy Rice Cakes', 생크림빵떡볶이: 'Cream Bun & Spicy Rice Cakes', '도미노 포테이토 피자': "Domino's Potato Pizza", '블랙타이거 쉬림프 피자': 'Black Tiger Shrimp Pizza',
  '켄싱턴리조트 애슐리 퀸즈 뷔페': 'Ashley Queens Buffet', '신화월드 랜딩 다이닝 해산물 뷔페': 'Seafood Buffet at Landing Dining',
}
// 뒤에 붙는 조리법. 긴 말부터 찾는다
const COOKED = Object.entries({
  구이: 'Grilled {}', 통구이: 'Whole Grilled {}', 양념구이: 'Seasoned Grilled {}', 연탄구이: 'Briquette-Grilled {}', 조림: 'Braised {}', 찜: 'Braised {}', 볶음: 'Stir-Fried {}', 튀김: 'Fried {}', 무침: 'Spicy {} Salad', 회무침: 'Spicy Raw {} Salad', 회: 'Raw {}', 물회: 'Cold Raw {} Soup', 숙회: 'Parboiled {}', 탕: '{} Soup', 국: '{} Soup', 찌개: '{} Stew', 찌게: '{} Stew', 전골: '{} Hot Pot', 국밥: '{} Soup with Rice', 해장국: '{} Hangover Soup', 매운탕: 'Spicy {} Stew', 뚝배기: '{} Hot Pot Stew', 칼국수: '{} Knife-Cut Noodles', 막국수: '{} Buckwheat Noodles', 국수: '{} Noodles', 냉면: '{} Cold Noodles', 밀면: '{} Wheat Noodles', 라면: '{} Ramyeon', 짬뽕: 'Spicy {} Noodles', 죽: '{} Porridge', 덮밥: '{} Rice Bowl', 비빔밥: '{} Bibimbap', 돌솥밥: '{} Stone Pot Rice', 솥밥: '{} Pot Rice', 쌈밥: '{} with Leafy Wraps', 밥: '{} Rice', 정식: '{} Set Meal', 코스: '{} Course', 요리: '{} Dishes', 두루치기: 'Spicy Stir-Fried {}', 주물럭: 'Marinated Grilled {}', 불고기: '{} Bulgogi', 삼합: '{} Trio', 전: '{} Pancake', 샤브샤브: '{} Shabu-Shabu', 샤브: '{} Shabu-Shabu', 뷔페: '{} Buffet', 냉채: 'Chilled {}', 세트: '{} Set', 미역국: '{} & Seaweed Soup', 만두: '{} Dumplings', 피자: '{} Pizza',
}).sort(([a], [b]) => b.length - a.length)
const LONGEST_FOOD = Math.max(...Object.keys(FOODS).map((w) => w.length))

/** 아는 낱말만으로 나눌 수 있으면 나눈다. 돼지양념갈비 → Pork Marinated Ribs */
function compound(text) {
  if (!text) return []
  for (let n = Math.min(text.length, LONGEST_FOOD); n > 0; n--) {
    const word = FOODS[text.slice(0, n)]
    const rest = word && compound(text.slice(n))
    if (rest) return [word, ...rest]
  }
  return null
}

/** 흑돼지 + 오겹살 → Skin-On Black Pork Belly. 고기 이름이 두 번 나오지 않게 한다 */
const joinFood = ([first, ...rest]) => rest.reduce((line, word) => {
  const meat = line.match(/(Black )?Pork$/)?.[0]
  return meat && word.includes('Pork') ? line.slice(0, -meat.length) + word.replace('Pork', meat) : `${line} ${word}`
}, first)

const dish = memo((name) => {
  if (!/[가-힣]/.test(name)) return name
  if (FOODS[name]) return FOODS[name]
  if (/\s/.test(name)) return words(name).map(dish).join(' ')
  for (const [how, pattern] of COOKED) {
    if (!name.endsWith(how) || name.length === how.length) continue
    const base = compound(name.slice(0, -how.length))
    if (base) return pattern.replace('{}', joinFood(base))
  }
  const parts = compound(name)
  return parts ? joinFood(parts) : capital(romanize(name))
})

/** 대표 메뉴 한 줄. '갈치조림,전복뚝배기'처럼 여러 개면 하나씩 옮긴다 */
export const menuName = memo((menu) => (menu ?? '').split(/[,.ㆍ·]/).map((m) => m.trim()).filter(Boolean).map(dish).join(', '))

const BIZ = {
  전체: 'All', 한식: 'Korean', 일식: 'Japanese', 중식: 'Chinese', 양식: 'Western', 서양식: 'Western', 경양식: 'Western', 분식: 'Korean snacks', '카페·디저트': 'Café & dessert', 기타: 'Other', 뷔페식: 'Buffet', '외국 음식': 'International',
  일반음식점: 'Restaurant', '패스트푸드/치킨': 'Fast food & chicken', '해산물/찜': 'Seafood', '일식 (횟집)': 'Japanese (raw fish)', '한식 (국밥/탕/면)': 'Korean (soups & noodles)', '한식 (육류)': 'Korean (meat)', '한식 (일반/백반)': 'Korean (home-style)',
}
export const bizName = (biz) => (biz ? BIZ[biz] ?? dish(biz) : '')

/* ── 지도 글자 ── */

const LANDMARKS = {
  제주국제공항: 'Jeju International Airport', 한라산: 'Hallasan', 성산일출봉: 'Seongsan Ilchulbong', 만장굴: 'Manjanggul Cave', 비자림: 'Bijarim Forest', 우도: 'Udo', 천지연폭포: 'Cheonjiyeon Falls', 천제연폭포: 'Cheonjeyeon Falls', 정방폭포: 'Jeongbang Falls', 주상절리: 'Jusangjeolli Cliff', '용머리 해안': 'Yongmeori Coast', 용두암: 'Yongduam Rock', 섭지코지: 'Seopjikoji', 섬도코지: 'Seopjikoji', 신제주: 'Sinjeju', 신서귀포: 'Sin-Seogwipo', '산굼부리 분화구': 'Sangumburi Crater',
}
// 뒤에 붙는 말. 긴 말부터 찾는다
const PLACES = Object.entries({
  해수욕장: ' Beach', ' 해수욕장': ' Beach', 해변: ' Beach', ' 해변': ' Beach', 해안도로: ' Coastal Road', 폭포: ' Falls', 오름: ' Oreum', 봉: '-bong', 포구: ' Harbor', 항: ' Port', 선착장: ' Pier', 전망대: ' Lookout', 공원: ' Park', 박물관: ' Museum', 미술관: ' Art Museum', 도서관: ' Library', 수목원: ' Arboretum', 휴양림: ' Recreation Forest', 테마파크: ' Theme Park', 컨트리클럽: ' Country Club', 골프장: ' Golf Course', 골프클럽: ' Golf Club',
  어린이집: ' Daycare', 유치원: ' Kindergarten', 초등학교: ' Elementary School', 중학교: ' Middle School', 고등학교: ' High School', 대학교: ' University', 병원: ' Hospital', 의원: ' Clinic', 치과의원: ' Dental Clinic', 치과: ' Dental Clinic', 한의원: ' Korean Medicine Clinic', 약국: ' Pharmacy', 보건소: ' Health Center', 보건지소: ' Health Center', 우체국: ' Post Office', 경찰서: ' Police Station', 파출소: ' Police Box', 소방서: ' Fire Station', 주민센터: ' Community Center', 읍사무소: '-eup Office', 면사무소: '-myeon Office', 마을회관: ' Village Hall', 시청: ' City Hall', 시장: ' Market', 터미널: ' Terminal', 체육관: ' Gym', 운동장: ' Stadium', 교회: ' Church', 성당: ' Catholic Church',
  아파트: ' Apartments', 빌라: ' Villa', 호텔: ' Hotel', 리조트: ' Resort', 펜션: ' Pension', 게스트하우스: ' Guesthouse', 주유소: ' Gas Station', 주차장: ' Parking', 마을: ' Village', 입구: ' Entrance', 삼거리: ' Junction', 사거리: ' Intersection', 오거리: ' Intersection', 로터리: ' Rotary', 교차로: ' Intersection', 대로: '-daero', 로: '-ro', 길: '-gil',
}).sort(([a], [b]) => b.length - a.length)

/** 지도에 적힌 이름. 도로, 오름, 정류장까지 모두 바꾼다 */
export const mapName = memo((name) => {
  if (!/[가-힣]/.test(name)) return name
  if (LANDMARKS[name]) return LANDMARKS[name]
  const numbered = name.match(/^(.*[로길])(\d+)(번?)길$/) // 애월로1길, 태위로215번길
  if (numbered) return `${mapName(numbered[1])} ${numbered[2]}${numbered[3] && 'beon'}-gil`
  const [ko, en] = PLACES.find(([ko]) => name.endsWith(ko) && name.length > ko.length) ?? []
  if (ko) return mapName(name.slice(0, -ko.length).trimEnd()) + en
  if (/^[가-힣]{2,}\d*[시읍면동리]$/.test(name)) return placeName(name)
  return words(name).flatMap((w) => pairs(w).map(([, x]) => x)).join(' ')
})

/* ── 검색: 영어로 적은 말을 DB에 있는 한국어로 ── */

const plain = (text) => text.toLowerCase().normalize('NFD').replace(/[^a-z0-9가-힣]/g, '')
// 같은 음식을 부르는 다른 말. 영어로 부르는 이름과 소리 나는 대로 적은 이름을 함께 둔다
const ALIASES = {
  pork: '돼지', beef: '소고기', chicken: '치킨', 'fried chicken': '치킨', duck: '오리', bbq: '구이', barbecue: '구이', 'korean bbq': '구이', grill: '구이', grilled: '구이', 'pork bbq': '돼지', ribs: '갈비', rib: '갈비', galbi: '갈비',
  hairtail: '갈치', cutlassfish: '갈치', 'cutlass fish': '갈치', beltfish: '갈치', galchi: '갈치', mackerel: '고등어', fish: '회', 'raw fish': '회', sashimi: '회', hoe: '회', seafood: '해물', octopus: '낙지', crab: '게장', shrimp: '새우', eel: '장어', abalone: '전복', 'sea urchin': '성게', uni: '성게', oyster: '굴', squid: '오징어', sushi: '초밥',
  noodle: '국수', noodles: '국수', 'pork noodles': '고기국수', 'meat noodles': '고기국수', 'cold noodles': '냉면', naengmyeon: '냉면', 'black bean noodles': '짜장', jajangmyeon: '짜장', jjajangmyeon: '짜장', jjamppong: '짬뽕', kalguksu: '칼국수', ramen: '라멘', udon: '우동', soup: '탕', stew: '찌개', 'hangover soup': '해장국', haejangguk: '해장국', 'kimchi stew': '김치찌개', 'ginseng chicken': '삼계탕', samgyetang: '삼계탕', seolleongtang: '설렁탕', gukbap: '국밥', porridge: '죽', juk: '죽',
  bibimbap: '비빔밥', bulgogi: '불고기', samgyeopsal: '삼겹살', 'pork belly': '겹살', tteokbokki: '떡볶이', kimbap: '김밥', gimbap: '김밥', tofu: '두부', kimchi: '김치', dumpling: '만두', dumplings: '만두', mandu: '만두', jokbal: '족발', bossam: '보쌈', shabu: '샤브', 'shabu shabu': '샤브', tonkatsu: '돈까스', 'pork cutlet': '돈까스', curry: '카레', 'black pig': '흑돼지', heukdwaeji: '흑돼지',
  restaurant: '식당', pizza: '피자', pasta: '파스타', burger: '버거', burgers: '버거', hamburger: '버거', steak: '스테이크', buffet: '뷔페', coffee: '커피', cafe: '카페', dessert: '디저트', brunch: '브런치', 'fast food': '패스트푸드', korean: '한식', japanese: '일식', chinese: '중식', western: '양식', italian: '파스타', 'jeju city': '제주시', udo: '우도',
  'bbq chicken': '비비큐', bhc: '비에이치씨', kyochon: '교촌', kfc: '케이에프씨', 'compose coffee': '컴포즈', haidilao: '하이디라오',
}
const FILLERS = new Set(['restaurant', 'restaurants', 'food', 'foods', 'place', 'places', 'near', 'nearby', 'me', 'in', 'at', 'the', 'a', 'an', 'best', 'good', 'and', 'with', 'for', 'dish', 'dishes', 'branch'])

// 우진을 Woojin, Ujin 어느 쪽으로 적어도 찾도록 자주 섞어 쓰는 글자를 하나로 본다
const loose = (text) => plain(text).replace(/woo|oo|eu/g, 'u').replace(/eo/g, 'o').replace(/ae/g, 'e').replace(/ee/g, 'i').replace(/ch/g, 'j')
  .replace(/[kq]/g, 'g').replace(/t/g, 'd').replace(/p/g, 'b').replace(/l/g, 'r').replace(/(.)\1/g, '$1')

const phrases = memo(() => {
  const known = new Map()
  for (const [ko, en] of Object.entries(FOODS)) if (!known.has(plain(en))) known.set(plain(en), ko)
  for (const [ko, en] of BRANDS) known.set(plain(en), ko.replace(/\(.*\)/, ''))
  for (const ko of PLACE_WORDS) known.set(plain(romanize(ko)), ko)
  for (const [en, ko] of Object.entries(ALIASES)) known.set(plain(en), ko)
  return known
})

/** 식당 이름에서 영어로 적은 낱말과 맞는 한국어를 찾는다. 다 치지 않아도(geumneu) 찾는다 */
function fromStores(phrase, stores) {
  const text = loose(phrase)
  let start = null
  for (const { store_name: name } of stores) {
    if (!name) continue
    if (loose(storeName(name)) === text) return name
    for (const [ko, en] of storeWords(name)) {
      const word = loose(en)
      if (word === text) return ko
      if (!start && text.length > 2 && word.startsWith(text)) start = ko
    }
  }
  return start
}

/** 'black pork aewol' → '흑돼지 애월'. 모르는 말은 적은 그대로 찾는다 */
export function toKorean(text, stores = []) {
  const typed = words(text.replace(/[-,]+(eup|myeon|dong|ri|si)\b/gi, '').replace(/,/g, ' ')).filter(Boolean)
  if (!typed.some((w) => /[a-z]/i.test(w))) return text
  const useful = typed.filter((w) => !FILLERS.has(w.toLowerCase()))
  const left = useful.length ? useful : typed
  const known = phrases()
  const found = []
  while (left.length) {
    let taken = 0
    for (let n = Math.min(left.length, 5); n > 0 && !taken; n--) {
      const phrase = plain(left.slice(0, n).join(''))
      const ko = known.get(phrase) ?? (phrase && fromStores(phrase, stores))
      if (ko) {
        found.push(ko)
        taken = n
      }
    }
    if (!taken) {
      found.push(left[0])
      taken = 1
    }
    left.splice(0, taken)
  }
  return found.join(' ')
}
