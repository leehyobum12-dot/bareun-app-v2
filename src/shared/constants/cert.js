// src/shared/constants/cert.js
//
// [v3.2] 배지 인증 상수 (Single Source of Truth)
//
// 모든 배지 관련 정보의 단일 출처:
// - UI 표시용 한글 이름
// - DB JSONB 키
// - 아이콘, 색상 토큰, 설명
//
// 이 파일을 수정하면 CertBadge, AdminDashboard, StoreRegistration
// 모든 곳에 자동으로 반영됨

/**
 * UI 표시용 배지 옵션 (한글 이름 배열)
 */
export const CERT_OPTIONS = [
  '식품안심업소',
  '모범음식점',
  '나트륨 줄이기 실천음식점',
  '안심식당',
]

/**
 * 한글 배지 이름 → DB JSONB 키 매핑
 */
export const CERT_NAME_TO_KEY = {
  '식품안심업소': 'food_safety',
  '모범음식점': 'model_restaurant',
  '나트륨 줄이기 실천음식점': 'low_sodium',
  '안심식당': 'safe_restaurant',
}

/**
 * DB JSONB 키 → 한글 배지 이름 매핑 (역방향)
 */
export const CERT_KEY_TO_NAME = {
  'food_safety': '식품안심업소',
  'model_restaurant': '모범음식점',
  'low_sodium': '나트륨 줄이기 실천음식점',
  'safe_restaurant': '안심식당',
}

/**
 * 배지별 아이콘 (UI 표시용)
 */
export const CERT_ICONS = {
  'food_safety': '🛡️',
  'model_restaurant': '🏆',
  'low_sodium': '🧂',
  'safe_restaurant': '✅',
}

/**
 * 배지별 설명 (휴대폰 가게 상세에서 지정의 뜻을 펼쳐 볼 때)
 * 지정한 기관이 밝힌 만큼만 적고, 건강에 좋다거나 안전하다고 보증하지 않는다
 */
export const CERT_DESCRIPTIONS = {
  'food_safety': '식약처가 위생 상태를 평가해 우수하다고 지정한 곳이에요.',
  'model_restaurant': '일정한 기준을 갖춰 시·군·구가 지정한 곳이에요.',
  'low_sodium': '나트륨 줄이기에 참여해 지정받은 곳이에요. 메뉴마다 나트륨 양은 다를 수 있어요.',
  'safe_restaurant': '덜어 먹는 도구와 깨끗한 수저 관리 같은 수칙을 지켜 지자체가 지정한 곳이에요.',
}

/**
 * [v3.2] 배지별 디자인 토큰 (tokens.css 변수 활용)
 * CertBadge 컴포넌트에서 사용
 * 인증 배지는 모두 같은 회색으로 둔다. 초록·노랑은 나트륨 신호등(안전·주의)과 겹쳐
 * '모범음식점'이 경고처럼 읽혔다
 */
export const CERT_TOKENS = {
  '식품안심업소': { 
    bg: 'var(--gray-100)', 
    color: 'var(--ink-700)', 
    icon: '🛡️' 
  },
  '모범음식점': { 
    bg: 'var(--gray-100)', 
    color: 'var(--ink-700)', 
    icon: '🏆' 
  },
  '나트륨 줄이기 실천음식점': { 
    bg: 'var(--gray-100)', 
    color: 'var(--ink-700)', 
    icon: '🧂' 
  },
  '안심식당': { 
    bg: 'var(--gray-100)', 
    color: 'var(--ink-700)', 
    icon: '✅' 
  },
}