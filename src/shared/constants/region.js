// src/shared/constants/region.js
//
// [v3.3] 행정구역 표준화 — 필터 값 = 법정 정식명칭 (DB si와 일치)
//
// 설계 원칙:
//   1. DISTRICTS의 값은 DB의 si 컬럼(정식명칭)과 정확히 일치해야 함
//   2. 기존 동네 목록은 "단축 키" 상태로 LEGACY에 그대로 유지
//   3. 정식 키 변환은 SIDO_OFFICIAL(SSOT)이 자동 수행 → 수동 오타 원천 차단
//   4. 현재는 제주도만 실제 데이터, 나머지는 빈 배열(향후 확장 포인트)
//
// 출처: 행정안전부 법정동코드 체계, DDD Single Source of Truth 원칙

import { SIDO_OFFICIAL, SIDO_SHORT } from '@/core/utils/address'

/** 필터 select의 value (정식명칭 — DB si와 동일) */
export const DISTRICTS = ['전체 지역', ...Object.values(SIDO_OFFICIAL)]

// ─────────────────────────────────────────────────────────────
// ⬇️ 17개 시도 전체 구조 — 현재는 제주도만 실제 데이터
//    키는 단축명 유지 (변환은 아래에서 자동 수행됨)
//    향후 확장: 빈 배열에 동네 이름만 추가하면 됨
// ─────────────────────────────────────────────────────────────
const LEGACY_EMD_BY_SHORT = {
  '서울': [],  // TODO: Phase B 이후 확장 (강남구 역삼동, 삼성동 등)
  '부산': [],  // TODO: 해운대구 해운대동, 마린시티 등
  '대구': [],
  '인천': [],
  '광주': [],
  '대전': [],
  '울산': [],
  '세종': [],
  '경기': [],  // TODO: 군포시 금정동, 산본동 등
  '강원': [],
  '충북': [],
  '충남': [],
  '전북': [],
  '전남': [],
  '경북': [],
  '경남': [],
  '제주': [
    // 제주시 (행정동 기준)
    '연동', '노형동', '이도1동', '이도2동', '삼양동',
    '건입동', '화북동', '삼도1동', '삼도2동',
    '용담1동', '용담2동', '일도1동', '일도2동',
    '이호동', '도두동', '외도동', '내도동',
    '아라동', '오라동', '봉개동', '회천동',
    // 제주시 읍면
    '애월읍', '구좌읍', '조천읍', '한림읍',
    '한경면', '추자면', '우도면',
    // 서귀포시
    '서귀동', '중문동', '동홍동', '법환동',
    '보목동', '위미동', '하효동', '효돈동',
    '영천동', '송산동', '정방동', '중앙동',
    '천지동', '대륜동', '대천동',
    // 서귀포시 읍면
    '성산읍', '남원읍', '표선면', '안덕면', '대정읍',
  ],
}

/** ✅ v3.3: 단축 키 → 정식 키 자동 변환 (SSOT 기반) */
export const EMD_BY_DISTRICT = Object.fromEntries(
  Object.entries(LEGACY_EMD_BY_SHORT).map(([short, list]) => [
    SIDO_OFFICIAL[short] ?? short,   // '제주' → '제주특별자치도'
    list,
  ])
)

// Home.jsx의 select 라벨(약식 표시)용 재사용
export { SIDO_SHORT }

/**
 * [유틸] 동네 목록이 비어있는 시도 반환 (UI에서 select 숨김 용도)
 * @param {string} district - 정식명칭 (예: '제주특별자치도')
 * @returns {boolean} 동네 목록 존재 여부
 */
export const hasEmdList = (district) => {
  const list = EMD_BY_DISTRICT[district]
  return Array.isArray(list) && list.length > 0
}