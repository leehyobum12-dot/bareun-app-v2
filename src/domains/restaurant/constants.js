export const PAGE_SIZE = 20

/** 홈의 인증 버튼. value는 DB의 certs에 적힌 이름 */
export const CERT_FILTERS = [
  { label: '안심식당', value: '안심식당' },
  { label: '식품안심업소', value: '식품안심업소' },
  { label: '나트륨 줄이기', value: '나트륨줄이기' },
]

/*
 * [보안 계약] 손님 공개 조회용 컬럼 화이트리스트
 *
 * ⚠️ 이 목록은 아래 DB 객체와 "반드시" 일치해야 합니다.
 *   - get_nearby_restaurants() RETURNS TABLE (avoid_tags 포함 필요 — SQL 후속 과제)
 *   - (도입 시) restaurants_public 뷰
 * 민감/내부 컬럼(owner_id, is_verified, is_closed, confidence_score 등)은
 * 절대 추가하지 않습니다. 새 컬럼 추가 전 "손님에게 안전한가?"를 검토하세요.
 */
export const RESTAURANT_PUBLIC_COLUMNS = [
  'id', 'store_name', 'biz_type', 'phone',
  'road_name', 'lot_num', 'si', 'emd', 'lat', 'lng',
  'main_menu', 'est_sodium_mg', 'is_measurable', 'certs', 'avoid_tags', 'naver_url',
  'business_days', 'open_time', 'close_time', 'closed_days',
].join(', ');