export const PAGE_SIZE = 20

/**
 * 홈의 음식 버튼. 많이 찾는 끼니부터 놓는다.
 * name은 DB의 food_kind와 같아야 한다 (supabase/sql/store_kinds.sql의 sort_stores가 매일 밤 나눈다)
 */
export const FOODS = [
  { name: '밥·백반', dish: 'rice' },
  { name: '국밥·탕·면', dish: 'soup' },
  { name: '고기', dish: 'meat' },
  { name: '회·해산물', dish: 'fish' },
  { name: '중식', dish: 'jajang' },
  { name: '일식', dish: 'sushi' },
  { name: '양식·아시안', dish: 'pasta' },
  { name: '분식', dish: 'snack' },
  { name: '치킨·피자·버거', dish: 'chicken' },
  { name: '카페·빵', dish: 'cafe' },
]

/** 개인 식당과 체인점. value는 DB의 store_kind이고, 확실하지 않은 가게는 비어 있어 이름표도 없다 */
export const STORE_KINDS = [
  { label: '개인 식당', value: 'solo', icon: 'store' },
  { label: '체인점', value: 'chain', icon: 'stores' },
]

/** 홈의 인증 버튼. value는 DB의 certs에 적힌 이름 */
export const CERT_FILTERS = [
  { label: '안심식당', value: '안심식당' },
  { label: '식품안심업소', value: '식품안심업소' },
  { label: '모범음식점', value: '모범음식점' },
  { label: '나트륨 줄이기', value: '나트륨줄이기' },
]

/** 지도와 목록의 조건 묶음. key는 filterStore의 이름이고, 한 묶음에서 여러 개를 고를 수 있다 */
export const FILTER_GROUPS = [
  { key: 'food', name: '음식', options: FOODS.map(({ name, dish }) => ({ value: name, label: name, dish })) },
  { key: 'storeKind', name: '가게 종류', options: STORE_KINDS },
  { key: 'cert', name: '인증', options: CERT_FILTERS.map((c) => ({ ...c, icon: 'shield' })) },
]

/*
 * [보안 계약] 손님 공개 조회용 컬럼 화이트리스트
 *
 * ⚠️ 이 목록은 아래 DB 객체와 "반드시" 일치해야 합니다.
 *   - (도입 시) restaurants_public 뷰
 * 민감/내부 컬럼(owner_id, is_verified, is_closed, confidence_score 등)은
 * 절대 추가하지 않습니다. 새 컬럼 추가 전 "손님에게 안전한가?"를 검토하세요.
 */
export const RESTAURANT_PUBLIC_COLUMNS = [
  'id', 'store_name', 'biz_type', 'food_kind', 'store_kind', 'phone',
  'road_name', 'lot_num', 'province', 'sigungu', 'si', 'emd', 'lat', 'lng',
  'main_menu', 'est_sodium_mg', 'is_measurable', 'certs', 'avoid_tags', 'naver_url',
  'business_days', 'open_time', 'close_time', 'closed_days',
].join(', ');