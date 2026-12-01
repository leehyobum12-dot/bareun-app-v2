// src/shared/constants/region.js
//
// 시도 목록만 상수로 유지한다 (필터 select의 value = DB si 정식명칭).
// 시군구·읍면동은 DB 실데이터(list_region_options RPC)에서 가져온다
//   → src/domains/restaurant/hooks/useRegionOptions.js
// (DB는 '삼도일동' 같은 법정동 표기라 하드코딩 행정동 목록과 맞지 않았음)

import { SIDO_OFFICIAL, SIDO_SHORT } from '@/core/utils/address'

/** 필터 select의 value (정식명칭 — DB si와 동일) */
export const DISTRICTS = ['전체 지역', ...Object.values(SIDO_OFFICIAL)]

export { SIDO_SHORT }
