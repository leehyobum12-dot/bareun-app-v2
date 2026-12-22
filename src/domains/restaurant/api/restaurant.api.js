// src/domains/restaurant/api/restaurant.api.js

import { rpc, from, run } from '@/core/lib/api';
import { PAGE_SIZE, RESTAURANT_PUBLIC_COLUMNS } from '../constants';
import { districtOf } from '@/shared/constants/region';
import { ETC_BIZ, NAMED_BIZ_TYPES, matchesBizType } from '../lib/bizType';
import { containsPattern, orIlikePattern, orArrayLiteral } from '@/shared/utils/postgrestSearch';

/**
 * 지역·업종·회피 태그·키워드 필터 공통 적용.
 * 사용자 입력은 LIKE 와일드카드와 or() 구분자로 해석되지 않게 이스케이프한다.
 */
function applySearchFilters(q, filters) {
  if (filters.district) {
    // 공공데이터 식당은 si가 비어 있고 region('서귀포시 서귀동')에만 시 이름이 있다
    q = q.or(`si.eq.${filters.district},region.like.${filters.district}*`);
  }
  if (filters.emd) q = q.eq('emd', filters.emd);
  if (filters.bizType === ETC_BIZ) {
    NAMED_BIZ_TYPES.forEach((t) => { q = q.not('biz_type', 'like', containsPattern(t)); });
  } else if (filters.bizType) {
    q = q.like('biz_type', containsPattern(filters.bizType));
  }
  if (filters.avoidTags?.length) {
    q = q.or(`avoid_tags.is.null,avoid_tags.not.ov.${orArrayLiteral(filters.avoidTags)}`);
  }
  if (filters.keyword) {
    const pattern = orIlikePattern(filters.keyword);
    q = q.or(`store_name.ilike.${pattern},main_menu.ilike.${pattern}`);
  }
  return q;
}

/** Supabase 기본 최대 응답 행 수(1,000)와 같은 값 */
const MARKER_PAGE = 1000;

/**
 * [계약] 페이지는 이 객체만 압니다.
 * 자체 서버 이관 시 이 파일만 REST 구현으로 교체하세요.
 * 
 * [v3.2 수정 사항]
 * - listNearby에 p_radius_meters 파라미터 추가 (DB 함수 시그니처와 일치)
 */
export const RestaurantApi = {
  /**
   * [v3.2 수정] 주변 식당 조회 (PostGIS 반경 검색)
   * p_radius_meters 파라미터 추가로 사용자 반경 조정 가능
   */
  async listNearby({ lat, lng, filters, page, radiusMeters = 3000 }) {
    const rows = await rpc('get_nearby_restaurants', {
      user_lat: lat, 
      user_lng: lng,
      p_radius_meters: radiusMeters,  // ✅ 추가: 기본 3km
      p_si: null, // DB의 si가 비어 있어 아래에서 주소로 거른다
      p_emd: filters.emd,
      p_biz: filters.bizType === ETC_BIZ ? null : filters.bizType,
      p_avoid: filters.avoidTags, 
      p_keyword: filters.keyword,
    }, '식당 목록을 불러오지 못했습니다.');

    return (rows ?? []).filter((r) =>
      (!filters.district || districtOf(r) === filters.district) &&
      matchesBizType(r.biz_type, filters.bizType));
  },

  /* [7-c-1b] 인바운드 딥링크용 단건 조회 */
  async getById(id) {
    const { data } = await run(
      from('restaurants')
        .select(RESTAURANT_PUBLIC_COLUMNS)
        .eq('id', id)
        .eq('is_verified', true)
        .eq('is_closed', false)
        .maybeSingle(),
      '식당을 불러오지 못했습니다.'
    );
    return data;
  },

  /** AI 추천처럼 번호를 아는 식당 여러 곳 조회 (공개된 식당만) */
  async listByIds(ids) {
    const { data } = await run(
      from('restaurants')
        .select(RESTAURANT_PUBLIC_COLUMNS)
        .in('id', ids)
        .eq('is_verified', true)
        .eq('is_closed', false),
      '식당을 불러오지 못했습니다.'
    );
    return data ?? [];
  },

  /**
   * 필터 기반 식당 목록 조회 (위치 무관)
   */
  async listByFilter({ filters, page }) {
    let q = from('restaurants')
      .select(RESTAURANT_PUBLIC_COLUMNS)
      .eq('is_verified', true)
      .eq('is_closed', false);

    q = applySearchFilters(q, filters);

    const { data } = await run(
      q.order('id').range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1),
      '식당 목록을 불러오지 못했습니다.'
    );
    return data ?? [];
  },

  /**
   * 지도 마커용 경량 조회
   */
  async listMarkers({ filters }) {
    const all = [];
    // 서버가 한 번에 돌려주는 최대 행 수가 있어, 식당이 늘어나면 나눠서 받는다
    for (let start = 0; ; start += MARKER_PAGE) {
      const q = applySearchFilters(
        from('restaurants')
          .select('id, lat, lng, store_name, biz_type, main_menu')
          .eq('is_verified', true)
          .eq('is_closed', false),
        filters
      );
      const { data } = await run(
        q.order('id').range(start, start + MARKER_PAGE - 1),
        '지도 정보를 불러오지 못했습니다.'
      );
      all.push(...(data ?? []));
      if ((data?.length ?? 0) < MARKER_PAGE) return all;
    }
  },
};