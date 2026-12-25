// 식당, 메뉴, 동네, 지도 이름을 영어로 바꾼다.
// 식당 이름은 고유한 말은 소리 나는 대로, 음식과 가게 종류는 뜻으로 옮긴다: 순희네흑돼지 Sunhuine Black Pork
// 간판과 짝을 맞출 수 있게 화면에는 한국어 이름을 함께 보여 준다. 체인점은 그 회사가 쓰는 영어 이름으로 적는다.
import { capital, romanize } from './romanize.js'

export const words = (text) => text.trim().split(/\s+/)
export const memo = (fn) => {
  const known = new Map()
  return (key) => {
    if (!known.has(key)) known.set(key, fn(key))
    return known.get(key)
  }
}

/* ── 동네 ── */

const UNITS = { 시: 'si', 군: 'gun', 구: 'gu', 읍: 'eup', 면: 'myeon', 동: 'dong', 리: 'ri' }
const AREAS = { '전체 지역': 'All areas', '전체 동네': 'All neighborhoods', 연동: 'Yeon-dong', 전남광주: 'Jeonnam-Gwangju', 세종특별자치시: 'Sejong', 부산광역시: 'Busan', 대구광역시: 'Daegu', 울산광역시: 'Ulsan', 서울특별시: 'Seoul', 인천광역시: 'Incheon', 대전광역시: 'Daejeon' }

/** 애월읍 Aewol-eup, 하귀2리 Hagwi 2-ri */
const town = memo((name) => {
  if (!name) return ''
  if (AREAS[name]) return AREAS[name]
  if (/\s/.test(name)) return words(name).map(town).join(' ')
  const [, street, block] = name.match(/^(.+[동로])(\d)가$/) ?? [] // 성수동1가 Seongsu-dong 1-ga
  if (street) return `${street.endsWith('동') ? town(street) : `${capital(romanize(street.slice(0, -1)))}-ro`} ${block}-ga`
  const [, base, no, unit] = name.match(/^([가-힣]+?)(\d*)([시군구읍면동리])$/) ?? []
  return base ? `${capital(romanize(base))}${no && ` ${no}`}-${UNITS[unit]}` : capital(romanize(name))
})

/** 동네 이름 여러 개. 큰 곳부터 받아 영어 순서대로 작은 곳부터 적는다 */
export const placeName = (...names) => names.filter(Boolean).reverse().map(town).join(', ')

/* ── 식당 이름 ── */

// 앞에서부터 찾는다. 긴 이름을 먼저 적는다
export const BRANDS = Object.entries({
  교촌치킨: 'Kyochon Chicken', 'BBQ치킨': 'BBQ Chicken', '비비큐(BBQ)': 'BBQ Chicken', '비비큐(bbq)': 'BBQ Chicken', 비비큐치킨: 'BBQ Chicken', 비비큐: 'BBQ Chicken',
  BHC비에이치씨: 'bhc Chicken', BHC치킨: 'bhc Chicken', BHC: 'bhc Chicken', 비에이치씨치킨: 'bhc Chicken', 비에이치씨: 'bhc Chicken',
  '60계치킨': '60 Chicken', '60계': '60 Chicken', 푸라닭: 'Puradak Chicken', 자담치킨: 'Jadam Chicken', 네네치킨: 'Nene Chicken', 노랑통닭: 'Norang Tongdak',
  페리카나치킨: 'Pelicana Chicken', 멕시카나치킨: 'Mexicana Chicken', 호식이두마리치킨: 'Hosigi Two Chickens', 굽네치킨: 'Goobne Chicken', 불닭발땡초동대문엽기떡볶이: 'Yupdduk', 동대문엽기떡볶이: 'Yupdduk', 엽기떡볶이: 'Yupdduk', 노모어피자: 'No More Pizza', 죽이야기: 'Juk Story', 애슐리퀸즈: 'Ashley Queens',
  스타벅스: 'Starbucks', 파리바게뜨: 'Paris Baguette', 투썸플레이스: 'A Twosome Place', 파스쿠찌: 'Caffè Pascucci', 컴포즈커피: 'Compose Coffee', 메가엠지씨커피: 'Mega MGC Coffee', 빽다방: "Paik's Coffee", 이디야커피: 'Ediya Coffee', 폴바셋: 'Paul Bassett', 에이바우트: 'A’BOUT Coffee',
  써브웨이: 'Subway', 맘스터치: "Mom's Touch", 롯데리아: 'Lotteria', '한국맥도날드(유)': "McDonald's", 맥도날드: "McDonald's", 케이에프씨: 'KFC', 프랭크버거: 'Frank Burger', 퀴즈노스서브: 'Quiznos', 던킨: 'Dunkin’',
  도미노피자: "Domino's Pizza", 피자헛: 'Pizza Hut', 피자알볼로: 'Pizza Alvolo', 빽보이피자: 'Paik Boy Pizza', 청년피자: 'Youth Pizza',
  본죽앤비빔밥: 'Bonjuk & Bibimbap', 본죽엔비빔밥: 'Bonjuk & Bibimbap', '본죽&비빔밥': 'Bonjuk & Bibimbap', 본죽: 'Bonjuk', 본도시락: 'Bon Dosirak', 한솥도시락: 'Hansot', 한솥: 'Hansot',
  '(유)아웃백스테이크하우스코리아': 'Outback Steakhouse', 아웃백스테이크하우스코리아: 'Outback Steakhouse', 아웃백스테이크하우스: 'Outback Steakhouse', 아웃백: 'Outback Steakhouse', '씨제이푸드빌 빕스': 'VIPS', 하이디라오: 'Haidilao', 켄싱턴애슐리: 'Kensington Ashley', 신라스테이: 'Shilla Stay', 라라코스트: 'Lacoast', 포베이: 'Pho Bay', 스시무사: 'Sushi Musa',
}).sort(([a], [b]) => b.length - a.length)

// 이름을 띄어 적을 자리를 찾는 낱말. 값이 있으면 그 말로, 없으면 소리 나는 대로 적는다
// 전국 시·군·구와 많이 찾는 동네
const CITIES = '서울 부산 대구 인천 대전 울산 세종 광주 수원 성남 고양 용인 부천 안산 안양 남양주 화성 평택 의정부 시흥 파주 김포 광명 군포 이천 오산 하남 양주 구리 안성 포천 의왕 여주 동두천 과천 가평 양평 연천 강릉 속초 춘천 원주 동해 삼척 태백 홍천 횡성 영월 평창 정선 철원 화천 양구 고성 양양 청주 충주 제천 보은 옥천 영동 증평 진천 괴산 음성 단양 천안 보령 아산 서산 논산 계룡 당진 금산 부여 서천 청양 홍성 예산 태안 전주 군산 익산 정읍 김제 완주 진안 무주 임실 순창 고창 부안 목포 여수 순천 나주 담양 곡성 구례 고흥 보성 장흥 강진 해남 영암 무안 함평 영광 장성 완도 진도 신안 포항 경주 김천 안동 구미 영주 영천 상주 문경 경산 의성 청송 영양 영덕 청도 고령 성주 칠곡 예천 봉화 울진 울릉 창원 진주 통영 사천 김해 밀양 거제 양산 의령 함안 창녕 남해 하동 산청 함양 거창 합천 강남 서초 송파 강동 강서 강북 마포 용산 종로 성동 광진 동대문 중랑 성북 도봉 노원 은평 서대문 양천 구로 금천 영등포 동작 관악 해운대 사하 금정 연제 기장 영도 동래 수성 달서 달성 유성 대덕 덕진 완산 마산 진해 분당 일산 영통 권선 팔달 장안 기흥 수지 처인 덕양 상록 단원 만안 동안 판교 광교 동탄 송도 청라 영종 부평 계양 연수 미추홀 운정 배곧 위례 미사 다산 별내 마곡 여의도 잠실 신촌 홍대 이태원 명동 압구정 청담 역삼 논현 대치 신사 방배 반포 문정 가산 신림 사당 건대 왕십리 성수 합정 망원 상암 목동 화정 산본 평촌 범계 서면 광안리 남포 센텀 정관 명지 하단 동성로 상인 둔산 노은 봉명 불당 두정 오창 상무 수완 첨단 봉선 충장로 여서 웅천 조례 상남 정자 서현 야탑 미금 죽전 동백 보정 인계 삼성동 수영구 사상구'
export const PLACE_WORDS = `${CITIES} 제주 제주도 서귀포 서귀 중문 성산 성산포 성산일출봉 애월 한림 함덕 협재 모슬포 대정 표선 남원 세화 월정리 곽지 금능 김녕 하귀 외도 노형 연동 아라 오라 삼화 삼양 화북 이도 일도 삼도 용담 도두 건입 강정 동홍 서홍 신서귀포 신제주 사계 산방산 한라산 한라 탐라 영어교육도시 혁신도시 신시가지 쇠소깍 색달 대포 봉개 이호 이호테우 저지 화순 신화월드 우도 추자 추자도 동문 서사라 신연동 구제주 이도 연북로 법환 토평 도남 광양 탑동 구좌 조천 성읍 가시리 송악산 섭지 효돈 월평 도련 인제 이도이동`.split(' ')
export const NAME_WORDS = {
  ...Object.fromEntries(BRANDS.filter(([ko]) => /^[가-힣]{3,}$/.test(ko))),
  ...Object.fromEntries(`명가 본가 원조 할망 할매 하르방 돌하르방 삼춘 삼춘네 어멍 모이세 미향 미풍 산방 김명자 은희네 순희네 토속 고집 돈가 흑섬 가마골 밥상 주막 포차 회관 한상 보쌈 쌈 수산 장터 옹기 한끼 일품 별미 만찬 갯바위 갯물 퐁낭 올레 숨비 바당 마당 소반 식육 정육 도새기 도야지 대박 착한 두마리 우리네 시원한 꽃돼지 꿈에그린 이대 동문시장 가야 남도 전주 부산 서울 나주 통영 강남 광동 노포 대가 장수 황금 숙성 통큰 큰맘 우리 이천 얼큰 시원 얼큰이 꺼멍 까망 연탄 가락 정직한 뚱뚱이네 추자 본섬 한솥 상회 나라 마니아 마라홍탕 조마루 가람 진미 만복 삼다 탐나 엉또 상희네 장가네 남가네 윤가네 한가네 백가네 정가네 양씨네 김씨네 윤씨네 현가네 오가네 삼미 삼대 신미 순풍 미친 온담 동춘 태선 태하 영복 칠돈가 월드컵점 와랑와랑 도민 모살 신창 사계절 바로 다금바리 돔베 뒷고기 소드래 궁한스 서진향 신우성 좋아좋아 꾸브라꼬 스시무사 우쿠야 노형 허디거디 돈삼겹 돈블랙 광장`.split(/\s+/).map((w) => [w, null])),
  // 가게 종류
  식당: 'Restaurant', 음식점: 'Restaurant', 한식당: 'Korean Restaurant', 중식당: 'Chinese Restaurant', 양식당: 'Western Restaurant', 정육식당: 'Butcher Restaurant', 식육식당: 'Butcher Restaurant', 전문점: 'Specialty Restaurant', 횟집: 'Raw Fish House', 회센타: 'Raw Fish Center', 회센터: 'Raw Fish Center', 고깃집: 'Meat House', 고기집: 'Meat House', 밥집: 'Bapjip', 초밥집: 'Sushi House', 우동집: 'Udon House', 가든: 'Garden', 농원: 'Farm', 목장: 'Ranch', 마을: 'Village', 부엌: 'Kitchen', 식탁: 'Table', 뷔페: 'Buffet', 부페: 'Buffet', 마트: 'Mart', 시장: 'Market', 분식: 'Snacks', 반점: 'Chinese Restaurant', 별관: 'Annex', 국수회관: 'Noodle House', 해장국집: 'Hangover Soup House', 손두부집: 'Handmade Tofu House', 뽈살집: 'Pork Cheek House',
  // 음식. 이름이 너무 길어지지 않게 메뉴보다 짧게 적는다
  국수: 'Noodles', 국수마당: 'Noodle Madang', 국수나라: 'Noodle Nara', 국수바다: 'Noodle Bada', 국수대표: 'Noodle Daepyo', 고기국수: 'Pork Noodles', 칼국수: 'Knife-Cut Noodles', 손칼국수: 'Handmade Knife-Cut Noodles', 장칼국수: 'Spicy Knife-Cut Noodles', 보말칼국수: 'Sea Snail Noodles', 보말: 'Sea Snail', 냉면: 'Cold Noodles', 랭면: 'Cold Noodles', 밀면: 'Cold Wheat Noodles', 막국수: 'Buckwheat Noodles', 소바: 'Soba', 우동: 'Udon', 라면: 'Ramyeon', 라멘: 'Ramen', 짜장: 'Black Bean Noodles', 짬뽕: 'Spicy Seafood Noodles', 해물짬뽕: 'Spicy Seafood Noodles', 짬뽕라면: 'Spicy Ramyeon', 순두부짬뽕: 'Soft Tofu Spicy Noodles', 마라탕: 'Malatang', 교자: 'Gyoza',
  해장국: 'Hangover Soup', 뼈해장국: 'Pork Bone Hangover Soup', 국밥: 'Rice Soup', 돼지국밥: 'Pork Rice Soup', 굴국밥: 'Oyster Rice Soup', 콩나물국밥: 'Bean Sprout Rice Soup', 순대: 'Korean Sausage', 순대국: 'Korean Sausage Soup', 순댓국: 'Korean Sausage Soup', 순대국밥: 'Korean Sausage Soup', 설렁탕: 'Ox Bone Soup', 곰탕: 'Beef Soup', 나주곰탕: 'Naju Beef Soup', 닭곰탕: 'Chicken Soup', 갈비탕: 'Short Rib Soup', 족탕: 'Ox Foot Soup', 뼈다귀탕: 'Pork Bone Soup', 뼈다귀: 'Pork Bone Soup', 감자탕: 'Pork Bone Stew', 뼈감자탕: 'Pork Bone Stew', 삼계탕: 'Ginseng Chicken Soup', 초계탕: 'Chilled Chicken Soup', 추어탕: 'Loach Soup', 동태탕: 'Pollock Stew', 해물탕: 'Seafood Stew', 몸국: 'Seaweed & Pork Soup', 육개장: 'Spicy Beef Soup', 김치찌개: 'Kimchi Stew', 부대찌개: 'Army Stew', 순두부: 'Soft Tofu Stew', 손두부: 'Handmade Tofu', 뚝배기: 'Hot Pot', 해물뚝배기: 'Seafood Hot Pot', 전골: 'Hot Pot', 샤브: 'Shabu', 샤브샤브: 'Shabu-Shabu',
  흑돼지: 'Black Pork', 흑돈: 'Black Pork', 돼지: 'Pork', 고기: 'Meat', 생고기: 'Fresh Meat', 말고기: 'Horse Meat', 한우: 'Hanwoo Beef', 한우촌: 'Hanwoo Beef Village', 흑염소: 'Black Goat', 오리: 'Duck', 닭: 'Chicken', 토종닭: 'Free-Range Chicken', 갈비: 'Ribs', 숯불갈비: 'Charcoal Ribs', 돼지갈비: 'Pork Ribs', 닭갈비: 'Spicy Chicken', 삼겹살: 'Pork Belly', 대패삼겹살: 'Thin Pork Belly', 갈매기: 'Pork Skirt', 뽈살: 'Pork Cheek', 족발: "Pig's Feet", 두루치기: 'Spicy Pork', 흑돼지두루치기: 'Spicy Black Pork', 주물럭: 'Marinated Pork', 돼지주물럭: 'Marinated Pork', 두마리치킨: 'Two Chickens', 족발왕: "Pig's Feet King", 고기왕: 'Meat King', 갈치왕: 'Cutlassfish King', 삼합: 'Trio', 해장국의: 'Hangover Soup', 흑돼지가: 'Black Pork', 빵과: 'Bread &', 한우와: 'Hanwoo Beef &', 셰프와: 'Chef &', 김치와: 'Kimchi &', 곱창: 'Gopchang', 막창: 'Makchang', 불막창: 'Spicy Makchang', 불닭발: 'Spicy Chicken Feet', 닭발: 'Chicken Feet', 치킨: 'Chicken', 통닭: 'Fried Chicken', 닭강정: 'Sweet Crispy Chicken', 찜닭: 'Braised Chicken', 돈까스: 'Pork Cutlet', 수육: 'Boiled Pork',
  구이: 'Grill', 숯불구이: 'Charcoal Grill', 화로구이: 'Charcoal Grill', 연탄구이: 'Briquette Grill', 돌판: 'Stone Plate', 화로: 'Hwaro', 화덕: 'Oven', 숯불: 'Charcoal Grill', 참숯: 'Charcoal', 조림: 'Braised Fish', 무한리필: 'All You Can Eat', 솥뚜껑: 'Iron Lid', 직화: 'Direct Fire',
  회: 'Raw Fish', 물회: 'Cold Raw Fish Soup', 고등어회: 'Raw Mackerel', 고등어쌈밥: 'Mackerel & Leafy Wraps', 고등어: 'Mackerel', 갈치: 'Cutlassfish', 갈치조림: 'Braised Cutlassfish', 통갈치: 'Whole Cutlassfish', 갈칫집: 'Cutlassfish House', 칼치집: 'Cutlassfish House', 자리돔: 'Damselfish', 명태: 'Pollock', 코다리: 'Half-Dried Pollock', 코다리찜: 'Braised Pollock', 아구찜: 'Braised Monkfish', 아귀찜: 'Braised Monkfish', 복집: 'Pufferfish House', 참치: 'Tuna', 연어: 'Salmon', 옥돔: 'Tilefish', 멸치: 'Anchovy', 광어: 'Flounder', 장어: 'Eel', 바다장어: 'Sea Eel', 민물장어: 'Freshwater Eel', 장어집: 'Eel House', 무태장어: 'Marbled Eel', 명태조림: 'Braised Pollock', 말가든: 'Horse Meat Garden', 스시앤: 'Sushi Aen', 낙지: 'Octopus', 쭈꾸미: 'Baby Octopus', 전복: 'Abalone', 산호전복: 'Coral Abalone', 해물: 'Seafood', 해산물: 'Seafood', 바지락: 'Clam', 조개: 'Clam', 소라: 'Conch', 성게: 'Sea Urchin', 대게: 'Snow Crab', 간장게장: 'Soy-Marinated Crab', 게장: 'Marinated Crab', 다슬기: 'Freshwater Snail', 초밥: 'Sushi', 스시: 'Sushi',
  쌈밥: 'Rice with Leafy Wraps', 돌솥밥: 'Stone Pot Rice', 비빔밥: 'Bibimbap', 보리밥: 'Barley Rice', 쌀밥: 'Rice', 집밥: 'Home-Style Meal', 갈비밥: 'Rib Rice', 해물밥: 'Seafood Rice', 한그릇: 'Bowl', 김치찜: 'Braised Kimchi', 덮밥: 'Rice Bowl', 김밥: 'Gimbap', 떡볶이: 'Tteokbokki', 정식: 'Set Meal', 한정식: 'Korean Full-Course Meal', 백반: 'Set Meal', 한식: 'Korean Food', 중식: 'Chinese Food', 일식: 'Japanese Food', 경양식: 'Western Food', 한식뷔페: 'Korean Buffet', 중화요리: 'Chinese Food', 요리: 'Food', 갈치요리: 'Cutlassfish', 버섯: 'Mushroom', 메밀: 'Buckwheat', 누룽지: 'Scorched Rice', 핫도그: 'Hot Dog', 간식: 'Snacks', 탕수육: 'Sweet & Sour Pork', 빵: 'Bread', 맥주: 'Beer', 바베큐: 'Barbecue', 보리: 'Bori', 김치: 'Kimchi', 와사비: 'Wasabi', 미나리: 'Minari',
  바다: 'Bada', 해녀: 'Haenyeo', 어부: 'Fisherman', 어촌: 'Fishing Village', 등대: 'Lighthouse',
  // 외래어는 본디 영어로
  카페: 'Cafe', 까페: 'Cafe', 카페테리아: 'Cafeteria', 커피: 'Coffee', 호텔: 'Hotel', 리조트: 'Resort', 라운지: 'Lounge', 레스토랑: 'Restaurant', 다이닝: 'Dining', 다이닝룸: 'Dining Room', 피자: 'Pizza', 피자몰: 'Pizza Mall', 핏제리아: 'Pizzeria', 파스타: 'Pasta', 버거: 'Burger', 스테이크하우스: 'Steakhouse', 스테이크: 'Steak', 키친: 'Kitchen', 셰프스키친: "Chef's Kitchen", 셰프: 'Chef', 테이블: 'Table', 하우스: 'House', 타운: 'Town', 차이나타운: 'Chinatown', 그릴: 'Grill', 클럽: 'Club', 클럽하우스: 'Clubhouse', 스타트하우스: 'Starthouse', 테라스: 'Terrace', 스카이힐: 'Skyhill', 롯데: 'Lotte', 롯데스카이힐: 'Lotte Skyhill', 델리: 'Deli', 핫델리: 'Hot Deli',
  앤: '&', 앤드: '&', 더: 'The', 더플레이스: 'The Place', 플레이스: 'Place', 시청: 'City Hall', 도청: 'Provincial Hall', 법원: 'Courthouse', 공항: 'Airport', 제주공항: 'Jeju Airport', 제주국제공항: 'Jeju International Airport', 제주국제공항점: 'Jeju International Airport Branch', 서귀포시: 'Seogwipo', 합동청사: 'Government Complex', 국제공항: 'International Airport', 국제선: 'International Terminal', 제주항: 'Jeju Port', 해안도로: 'Coastal Road', 해변: 'Beach', 해수욕장: 'Beach', 드림타워: 'Dream Tower', 월드컵: 'World Cup', 스타디움: 'Stadium', 서귀포광장: 'Seogwipo Plaza', 중앙: 'Jungang', 소노캄: 'Sono Calm', 소노벨: 'Sono Belle', 신화월드: 'Shinhwa World', 하젠: 'Hazen', 라이브러리: 'Library', 영어교육도시: 'English Education City', 영어마을: 'English Village', 혁신도시: 'Innovation City', 에듀시티: 'Edu City', 올레시장: 'Olle Market', 동문시장: 'Dongmun Market', 여고: "Girls' High School",
  본점: 'Main Branch', 오리엔탈: 'Oriental', 그랜드조선: 'Grand Josun', 이태리: 'Italy', 아일랜드: 'Island', 미스터: 'Mr.', 디티: 'DT', 한라대: 'Halla Univ.', 신화테마파크: 'Shinhwa Theme Park', 경기장: 'Stadium', 운동장: 'Stadium', 종합경기장: 'Stadium', 종합운동장: 'Stadium', 아이스크림: 'Ice Cream', 샤브올데이: 'Shabu All Day', 트럭: 'Truck', 트레인: 'Train', 블루: 'Blue', 블랙: 'Black', 레드: 'Red', 그린: 'Green', 카우보이: 'Cowboy', 클라우드: 'Cloud', 차이나: 'China', 코리아: 'Korea', 메디: 'Medi', 스토리: 'Story', 크랩: 'Crab', 이자카야: 'Izakaya', 비스트로: 'Bistro', 플러스: 'Plus', 파크: 'Park', 베이: 'Bay', 고릴라: 'Gorilla', 헬스케어: 'Healthcare', 프라자: 'Plaza', 패밀리: 'Family', 스텔라: 'Stella', 사이공: 'Saigon', 콜로세움: 'Colosseum', 이마트: 'E-mart', 밀라네사: 'Milanesa', 홋카이도: 'Hokkaido', 베이징덕: 'Peking Duck', 북경오리: 'Peking Duck', 플레이사계: 'Play Sagye', 씨지브이: 'CGV',
  면옥: 'Noodle House', 푸드: 'Food', 푸드코트: 'Food Court', 포케: 'Poke', 도시락: 'Lunch Box', 꼬치: 'Skewers', 양꼬치: 'Lamb Skewers', 꼬마김밥: 'Mini Gimbap', 쌀국수: 'Pho', 육회: 'Beef Tartare', 카츠: 'Katsu', 백숙: 'Whole Chicken Soup', 솥밥: 'Pot Rice', 매운탕: 'Spicy Fish Stew', 청국장: 'Strong Soybean Stew', 두부: 'Tofu', 손만두: 'Handmade Dumplings', 만두: 'Dumplings', 불고기: 'Bulgogi', 불갈비: 'Grilled Ribs', 소갈비: 'Beef Ribs', 쪽갈비: 'Back Ribs', 떡갈비: 'Short Rib Patties', 소곱창: 'Beef Gopchang', 대창: 'Daechang', 왕족발: "King Pig's Feet", 풍천장어: 'Pungcheon Eel', 가마솥: 'Cauldron',
  센텀: 'Centum', 휴게소: 'Rest Area', 터미널: 'Terminal', 병원: 'Hospital', 대학교: 'University', 구청: 'District Office', 신도시: 'New Town', 지구: 'District', 사거리: 'Intersection', 공원: 'Park', 스퀘어: 'Square', 백화점: 'Department Store', 롯데백화점: 'Lotte Department Store', 현대백화점: 'Hyundai Department Store', 신세계백화점: 'Shinsegae Department Store', 롯데몰: 'Lotte Mall', 스타필드: 'Starfield', 아울렛: 'Outlet', 현대아울렛: 'Hyundai Outlet', 아이파크몰: "I'Park Mall", 신세계: 'Shinsegae', 현대: 'Hyundai',
  // 이름 하나가 통째로 영어인 곳
  에스에스클럽: 'SS Club', 보일링크랩: 'Boiling Crab', 아이갓에브리씽: 'I got everything', 콘페티: 'Confetti', 루브리카: 'Rubrica', 밀리우: 'Milieu', 아주르블루: 'Azure Blue', 엠제이벤처: 'MJ Venture', 홀리데이홀릭: 'Holiday Holic', 브라운워크룸: 'Brown Workroom', 켄싱턴오하스: 'Kensington Ohas', 레드페퍼: 'Red Pepper', 스카이파크: 'Skypark', 에프엔브이: 'FNV', 지앤엘: 'G&L', 아워홈: 'Ourhome', 푸드엠파이어: 'Food Empire', 카프리: 'Capri', 이클립스: 'Eclipse', 크랩잭: 'Crab Jack', 버거트레인: 'Burger Train', 한스에프엔씨: 'Hans F&C', 한스패밀리: 'Hans Family', 그랑제이: 'Grand J', 카페이피엘: 'Cafe IPL', 엔폴리우드: 'Enpoliwood', 루스트: 'Roost', 아시안쿡: 'Asian Cook', 비욘드: 'Beyond', 언더라운지: 'Under Lounge', 워터에이징: 'Water Aging', 윤스쿡: "Yun's Cook", 에스바: 'S Bar', 폰드메르바: 'Pondeumereu Bar', 이지파스타: 'Easy Pasta', 돈셰프: 'Don Chef', 셰프신: 'Chef Sin', 에코: 'Eco', 엘리시안: 'Elysian', 모던: 'Modern',
  한라대점교촌치킨: 'Kyochon Chicken Halla Univ. Branch', 한림협재점교촌치킨: 'Kyochon Chicken Hallim Hyeopjae Branch',
}
// 여러 말을 붙여 써서 낱말만으로는 나누기 어려운 이름. 띄어 쓸 자리만 적는다
const SPACED = `미풍정 식당/아구 듬뿍 알곤 마니/도르도르 라멘 앤 이자카야/담다 말/일품 순부두/명호 마농/탕화 쿵푸/명륜 진사/성산 일출봉/영 중화요리/범 식당/슌 식당/섬 돈까스/꾼 짬뽕/원 쭈꾸미/혼 참치/원 스시/미스터 봉 국밥/할래/티라한 식당/신 국수/동이 트는 집/밥이 보약/사랑 담은/예산 가마솥 장수촌/천둥 소리/민박사 봉평/조리제안/서귀 행복/강정 지구/제주돈 삼겹/풍천 연가/풍천 장어/화끈한 갈매기/서귀포 토속촌/오븐에 빠진 닭/매일 올레돈/서귀포시 축협/청정 제주촌/청솔 나무집/만조 이천 쌀밥/제주 고가네/전망 좋은 집/굽는/바다 풍경/풍경/꽃 가람/성산 해마루/옛날 옛적/일산 바지락/성산촌/미소 복집/을본/동쪽 고기/오조 해녀의 집/맛집/괸당네/부두회/동해 미락/천지 한우촌/걸메 도야지 통뼈/우리집/줍써/수연 흥부네/장수 버섯/꽃돼지촌/임숙현/삼형제/당케 올레/나그네 쉼터 어시장 수산/목장원 식당 바스메/오라방 식당/왕일번지/돌집 식당/육값하네 식육/통돌이 돈통가/광어다/제주 대광어 요리/백사장/구이 집/하영/목포 고을/황토 기와집/송도/큰 갯물/동산/동산 횟집/중문 예지원/최남단/요망진/이비가/셰프와/믿음 직화/신 옛촌/팔도 강산/복지 타운/용궁에 빠진 닭/장원 식당/삼다정/오동도/집 나간 왕새우 바람난 조개/정의골 도감소/작은 정원/낭만시대/멸치의 꿈/용왕 난드르/덕수 아이/삼거리/그때 그 집/고기 정류장/뻘떡 낙지/퍼주는 집/돈가/숲속의 컨벤션/병천 한가네/대패 고기집/탐모라/노인과 바다 참치/탐관오리/밥의 정석/천짓골/아랑 회/상희네 돈/백년 가야/짱 아저씨/허브 동산/이매화 지혜/대동강/농협/제주 수련원/골목집/위미 장가네/축산물/해물 라면/오빠네 본가/모모 언니/바다 간식/동해물/로드 삼점칠/육짜장/남국 풍미/고기에 오르다/야시장/학개론/횟집 학개론/이다/백년집/제주 대정/서작가/서귀포 호/야미/다정한 식탁/돌담 흑돼지/은 식당/알동네집/고향/전철우/물고기/전원일기/낭쿰낭쿰/해물 갈비/석이네 회/오일육/참더덕과/혁이네/우리 동네 윤성이네/어머니와 장독대/빨간 맛집/솔동산/새연교/최고의 밥상/큰 퐁낭/화고 보리 볏짚 초벌 구이/신시가지/내돈 니돈/맛깔 참죽/카부두인/죽 이야기/족발 왕/하효 어촌계/중화요리 양프로/홍쓰 덮밥/비석거리/족황상제/착한 마녀/쏭스 핫도그/뱃도새기/우야지/자연 샤브/명호 돗갈비/정가네/돌곱창/호주에서 온 스시/삿뽀로 우동집/명품/숙자네 숟가락 젓가락/누구나 홀딱 반한 닭/흑돼지가 있는 풍경/신라원/엉덩물/도남 오거리/날래 모슬포/낭뜰에 쉼팡/베라체/말이랑 흑도새기랑/명인 장원/바다 어사또/바다 잔치/바르다 김선생/장수촌/삼춘 이야기/서오릉/싱겟물 바당/호텔 구내/신도시/정순화 손두부/정우 말가든/말가든/축산 농협/일도 지구/쨍하고 회뜰날/천지연 무태장어/태백산/푸른 밤의 해안 속초 식당/남사골/홍대 개미/앞바다/살아 있는/어마장장/바우네/곱들락 탁희/숨어 있는 집/종달 수다뜰/달이 뜨는 식탁/마마무 말가든/은어의 집/누름돌/와흘 길따라/숲 소리/등대와 바당/더 전복/모두락/하도댁/팔오 냉삼집/몰래물/탕 앤 돈/한상/그린포크/남또리/웃뜨르 항아리/피슈/남가네 설악/고랫 물집/백제 옻녹두/한치비/우도 동굴/수다뜰/더 바삭/꽁양꽁양/산천단/오월 수산 장어집/동귀리/김사장네/소림각/물꼬 해녀의 집/그 초록/평대 성게/탐나는/종로/베이 통갈치/아라 지구/송당퐁닭 송당퐁당/온솥/신 춘하추동/착한집/밤은 짧고요 순살은 맛있고 맥주는 차가워요/내 손에 쏙/면 주막/영희네/서바다 한우/바다의 향기/곤밥 보리밥/깐숙이네/나고야 일식/도도름 한우와 흑돈/공작 흑돼지/옹포 별장/저지 포차/콩마루/해물 나무/옛날 깡통/가시버시 정육/숲속의 도토리/바다 속/청담/대왕 해물/숙희네/엔 폴리우드/오리 한마당/고우니/제주를 담다/세자매/조수리 순이네 집밥/제주 인생 곱창/아라 주는 전집/족발 신선생/황금 닭갈비/고향 숯불/육가 대표/황금 손가락/비바리/제철 별미/제주 여행 가야/삼성혈/메밀의 고향/풍화로/유메이/금악 퐁낭/파란 와사비/토끼와 거북이/돈 앤 삼겹/보배쌤 보리 김치와 게장/심야 식당/한라당 몰국수/부가네/검정 보리마씸/화로위/보리 짚불 구이/정도 솔잎 훈연/뱃머리/유수암/참조은/왓더 버거/섬바다/협재 섬바다/육계절/성심 조림/청년회/요미우돈 교자/부타소노/암행어사/선장네/채선당 한가득/사계절 닭 샤브/갈매기촌/합동청사/국민 낙곱새/탕화쿵푸/연동 객잔/꿈의 요리/족발 귀신/어곰탕/남경 어곰탕/불아더/용용 불닭발/치킨 피자/소 플러스/으랏차차 우동부/풀잎채 진고복/제주리 식탁/온담 국수/오늘은 국수/오늘은 감자탕/논짓물/오늘도 빵과 커피/동백집 우렁/근처/연북로 해물탕/주식회사/열정 국밥/또래오래/목우촌/열평 집밥/형제들/제주 도깨비 무한리필/기영이/이편한세상/왕표 고기/콩시루/뉴 청석골 칡냉면 전문/산난보왕/예원 동문시장/두그릇/까사디/제주 복진/가볼만한 곳/제주 족욕/과물 해변/계마신 오돌집/아름다운 동행 마실/치킨 앤 맥주/신라스테이 플러스/제주담 식당/태산봉/연화/이도 시청/첨단/한화/김용복 참치/독도 참치/나우 카페/룡천왕 갈비탕/오름 해산물/셰프와 흑돼지/큰맘 할매/흑도새기랑/갈매기살/두마리 찜닭/두찜/밥보 장터/서귀돈/오돈가/선장과 해녀/정가네 연탄 구이`.split('/')
const PHRASES = new Map(SPACED.map((name) => [name.replace(/ /g, ''), name.split(' ')]))
const COST = new Map([
  ...Object.keys(NAME_WORDS).map((w) => [w, { 1: 1.5, 2: 0.4 }[w.length] ?? 0.1]),
  ...[...PHRASES.keys(), ...PLACE_WORDS].map((w) => [w, 0.1]),
])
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
  return best[text.length].parts.flatMap((word) => PHRASES.get(word) ?? [word])
}
const say = (word) => NAME_WORDS[word] ?? capital(romanize(word))

/** 이름의 한 덩이를 [한국어, 영어] 짝으로. 숫자와 영문은 그대로 둔다 */
export function pairs(chunk) {
  return (chunk.match(/\d+(?:시간|시|분|호|층|가(?=[^가-힣]|감|$))|[가-힣]+|[^가-힣]+?(?=\d+[시분호층가]|[가-힣]|$)/g) ?? []).flatMap((run) => {
    const [, no, unit] = run.match(/^(\d+)([가-힣]+)$/) ?? []
    if (unit) return [[run, unit === '층' ? `${no}F` : unit === '호' ? `No. ${no}` : run === '24시' ? '24-Hour' : `${no}-${romanize(unit)}`]]
    return /[가-힣]/.test(run) ? split(run).map((w) => [w, say(w)]) : [[run, run]]
  })
}

const BRANCH = /^(.*?)(본점|직영점|점)$/
const NOT_BRANCH = /(음식점|전문점|백화점|편의점|반점|합점)$/
/** '중문점'은 Jungmun Branch */
function branch(chunk) {
  const [, before, inside] = chunk.match(/^([^(]*)\(([가-힣\d]+)\)$/) ?? [] // 두마리치킨(대정서광점)
  if (inside) return [...(before ? branch(before) : []), ...branch(inside)]
  const [, where, kind] = (!NOT_BRANCH.test(chunk) && chunk.match(BRANCH)) || []
  if (where === undefined || (kind === '점' && where.length < 2)) return pairs(chunk)
  const station = where.length > 2 && where.endsWith('역') // 강남역점
  return [...[...pairs(station ? where.slice(0, -1) : where), ...(station ? [['역', 'Station']] : [])].map(([ko, en]) => [ko, en, 'where']), [kind, kind === '본점' ? 'Main Branch' : 'Branch', 'branch']]
}

/** 식당 이름을 낱말마다 [한국어, 영어, 지점 자리]로. 검색할 때와 다른 언어로 옮길 때도 쓴다 */
export const storeWords = memo((name) => {
  let rest = name.replace(/^(\(주\)|㈜|주식회사)\s*|\s*주식회사$/g, '')
  const brand = BRANDS.find(([ko]) => rest.startsWith(ko))
  if (brand) rest = rest.slice(brand[0].length)
  return [...(brand ? [brand] : []), ...words(rest).filter(Boolean).flatMap(branch)]
})

export const storeName = memo((name) => {
  if (!name) return ''
  if (!/[가-힣]/.test(name)) return name
  const [, own] = name.match(/^[가-힣\s]+\(\s*([A-Za-z][^()가-힣]{3,})\)$/) ?? [] // 랜딩 다이닝(Landing Dining)
  if (own && !BRANDS.some(([ko]) => name.startsWith(ko))) return own.trim()
  return storeWords(name).map(([, en]) => en).join(' ')
    .replace(/([A-Za-z][A-Za-z ]*?) \(\s*([A-Za-z ]+?)\s*\)/g, (all, said, own) => (plain(said).endsWith(plain(own)) ? said : all)) // 카페(CAFE)는 한 번만
    .replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ ([),.!?])/g, '$1').trim()
})

/* ── 메뉴와 업종 ── */

export const FOODS = {
  // 재료
  흑돼지: 'Black Pork', 흑돈: 'Black Pork', 백돼지: 'Pork', 돼지: 'Pork', 돼지고기: 'Pork', 한우: 'Hanwoo Beef', 소고기: 'Beef', 쇠고기: 'Beef', 소: 'Beef', 닭: 'Chicken', 토종닭: 'Free-Range Chicken', 오리: 'Duck', 양: 'Lamb', 양고기: 'Lamb', 말고기: 'Horse Meat', 말: 'Horse Meat', 생고기: 'Fresh Meat', 흑염소: 'Black Goat',
  갈치: 'Cutlassfish', 통갈치: 'Whole Cutlassfish', 순살갈치: 'Boneless Cutlassfish', 고등어: 'Mackerel', 옥돔: 'Tilefish', 우럭: 'Rockfish', 고등어우럭양념: 'Seasoned Mackerel & Rockfish', 돔: 'Sea Bream', 광어: 'Flounder', 방어: 'Yellowtail', 대방어: 'Yellowtail', 참치: 'Tuna', 연어: 'Salmon', 코다리: 'Half-Dried Pollock', 동태: 'Pollock', 황태: 'Dried Pollock', 아구: 'Monkfish', 아귀: 'Monkfish', 객주리: 'Filefish', 자리: 'Damselfish', 멸치: 'Anchovy', 복어: 'Pufferfish', 생선: 'Fish', 활어: 'Live Fish', 참돔: 'Red Sea Bream', 간재미: 'Skate',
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
  인천국제공항: 'Incheon International Airport', 김포국제공항: 'Gimpo International Airport', 경복궁: 'Gyeongbokgung Palace', 창덕궁: 'Changdeokgung Palace', 덕수궁: 'Deoksugung Palace', 서울숲: 'Seoul Forest', 올림픽공원: 'Olympic Park', 여의도한강공원: 'Yeouido Hangang Park', 서울대공원: 'Seoul Grand Park', 롯데월드: 'Lotte World', 에버랜드: 'Everland', 북한산국립공원: 'Bukhansan National Park', 서울대학교: 'Seoul National University', 고려대학교: 'Korea University', 연세대학교: 'Yonsei University', 이화여자대학교: 'Ewha Womans University', 한양대학교: 'Hanyang University', 홍익대학교: 'Hongik University', 건국대학교: 'Konkuk University', 중앙대학교: 'Chung-Ang University', 경희대학교: 'Kyung Hee University',
  김해국제공항: 'Gimhae International Airport', 부산대학교: 'Pusan National University', 태종대: 'Taejongdae', 오륙도: 'Oryukdo', 대구국제공항: 'Daegu International Airport', 울산공항: 'Ulsan Airport', 경북대학교: 'Kyungpook National University', 계명대학교: 'Keimyung University', 울산대학교: 'University of Ulsan', 간절곶: 'Ganjeolgot', 대왕암공원: 'Daewangam Park',
  제주국제공항: 'Jeju International Airport', 한라산: 'Hallasan', 성산일출봉: 'Seongsan Ilchulbong', 만장굴: 'Manjanggul Cave', 비자림: 'Bijarim Forest', 우도: 'Udo', 천지연폭포: 'Cheonjiyeon Falls', 천제연폭포: 'Cheonjeyeon Falls', 정방폭포: 'Jeongbang Falls', 주상절리: 'Jusangjeolli Cliff', '용머리 해안': 'Yongmeori Coast', 용두암: 'Yongduam Rock', 섭지코지: 'Seopjikoji', 섬도코지: 'Seopjikoji', 신제주: 'Sinjeju', 신서귀포: 'Sin-Seogwipo', '산굼부리 분화구': 'Sangumburi Crater',
}
// 뒤에 붙는 말. 긴 말부터 찾는다
const PLACES = Object.entries({
  해수욕장: ' Beach', ' 해수욕장': ' Beach', 해변: ' Beach', ' 해변': ' Beach', 해안도로: ' Coastal Road', 폭포: ' Falls', 오름: ' Oreum', 봉: '-bong', 포구: ' Harbor', 항: ' Port', 선착장: ' Pier', 전망대: ' Lookout', 공원: ' Park', 박물관: ' Museum', 미술관: ' Art Museum', 도서관: ' Library', 수목원: ' Arboretum', 휴양림: ' Recreation Forest', 테마파크: ' Theme Park', 컨트리클럽: ' Country Club', 골프장: ' Golf Course', 골프클럽: ' Golf Club',
  어린이집: ' Daycare', 유치원: ' Kindergarten', 초등학교: ' Elementary School', 중학교: ' Middle School', 고등학교: ' High School', 대학교: ' University', 병원: ' Hospital', 의원: ' Clinic', 치과의원: ' Dental Clinic', 치과: ' Dental Clinic', 한의원: ' Korean Medicine Clinic', 약국: ' Pharmacy', 보건소: ' Health Center', 보건지소: ' Health Center', 우체국: ' Post Office', 경찰서: ' Police Station', 파출소: ' Police Box', 소방서: ' Fire Station', 주민센터: ' Community Center', 읍사무소: '-eup Office', 면사무소: '-myeon Office', 마을회관: ' Village Hall', 행정복지센터: ' Community Center', 여객선터미널: ' Ferry Terminal', 골프연습장: ' Driving Range', 구청: '-gu Office', 군청: '-gun Office', 시청: ' City Hall', 시장: ' Market', 터미널: ' Terminal', 체육관: ' Gym', 운동장: ' Stadium', 교회: ' Church', 성당: ' Catholic Church',
  아파트: ' Apartments', 빌라: ' Villa', 호텔: ' Hotel', 리조트: ' Resort', 펜션: ' Pension', 게스트하우스: ' Guesthouse', 주유소: ' Gas Station', 주차장: ' Parking', 역: ' Station', 마을: ' Village', 입구: ' Entrance', 삼거리: ' Junction', 사거리: ' Intersection', 오거리: ' Intersection', 로터리: ' Rotary', 교차로: ' Intersection', 대로: '-daero', 로: '-ro', 길: '-gil',
}).sort(([a], [b]) => b.length - a.length)

/** 지도에 적힌 이름. 도로, 오름, 정류장까지 모두 바꾼다 */
export const mapName = memo((name) => {
  if (!/[가-힣]/.test(name)) return name
  if (LANDMARKS[name]) return LANDMARKS[name]
  const numbered = name.match(/^(.*[로길])(\d+)(번?)길$/) // 애월로1길, 태위로215번길
  if (numbered) return `${mapName(numbered[1])} ${numbered[2]}${numbered[3] && 'beon'}-gil`
  const [ko, en] = PLACES.find(([ko]) => name.endsWith(ko) && name.length > ko.length) ?? []
  if (ko) return mapName(name.slice(0, -ko.length).trimEnd()) + en
  if (/^([가-힣]{2,}\d*[시읍면동리]|[가-힣]{1,3}[구군])$/.test(name)) return placeName(name)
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
    if (loose(storeName(name)) === text || loose(storeWords(name).map(([ko]) => romanize(ko)).join('')) === text) return name
    for (const [ko, en] of storeWords(name)) {
      // 뜻으로 옮긴 말은 간판을 읽은 소리로도 찾는다: Black Pork, Heukdwaeji
      const heard = [loose(en), loose(romanize(ko))]
      if (heard.includes(text)) return ko
      if (!start && text.length > 2 && heard.some((word) => word.startsWith(text))) start = ko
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
