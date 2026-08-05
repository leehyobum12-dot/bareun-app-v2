// src/core/utils/address.js
//
// [v3.3] 주소 정규화 단일 진입점
// Daum Postcode 원본 → 국가 표준 법정구역 3계층 변환

/** Daum sido(약식) → 행정구역 정식명칭 */
export const SIDO_OFFICIAL = {
  서울: '서울특별시', 부산: '부산광역시', 대구: '대구광역시',
  인천: '인천광역시', 광주: '광주광역시', 대전: '대전광역시',
  울산: '울산광역시', 세종: '세종특별자치시',
  경기: '경기도', 강원: '강원특별자치도',
  충북: '충청북도', 충남: '충청남도',
  전북: '전북특별자치도', 전남: '전라남도',
  경북: '경상북도', 경남: '경상남도',
  제주: '제주특별자치도',
}

/** UI 표시용 약식 라벨 (저장은 항상 정식명칭) */
export const SIDO_SHORT = Object.fromEntries(
  Object.entries(SIDO_OFFICIAL).map(([short, official]) => [official, short])
)

/**
 * Daum Postcode oncomplete 데이터 → 표준 주소 객체
 * @returns {{ si, sigungu, emd, road_name, lot_num }}
 */
export function normalizeAddress(d) {
  const short = (d.sido || '').trim()
  return {
    si: SIDO_OFFICIAL[short] ?? short,   // 표준 위반 데이터 방지
    sigungu: (d.sigungu || '').trim(),   // 시·군·구 (신설 계층)
    emd: (d.bname || '').trim(),         // 읍·면·동
    road_name: d.roadAddress || '',
    lot_num: d.jibunAddress || '',
  }
}