// src/domains/restaurant/api/restaurant.api.js

import { from, rpc, run } from '@/core/lib/api';
import { PAGE_SIZE, RESTAURANT_PUBLIC_COLUMNS } from '../constants';
import { ETC_BIZ, NAMED_BIZ_TYPES } from '../lib/bizType';
import { searchColumns, searchWords } from '../lib/search';
import { distanceMeters } from '@/core/utils/geo';
import { containsPattern, orIlikePattern, orArrayLiteral } from '@/shared/utils/postgrestSearch';
import { tr } from '@/core/i18n';

/**
 * 지역·업종·인증·회피 태그·키워드 필터 공통 적용.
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
  if (filters.cert) q = q.ilike('certs', containsPattern(filters.cert));
  if (filters.avoidTags?.length) {
    q = q.or(`avoid_tags.is.null,avoid_tags.not.ov.${orArrayLiteral(filters.avoidTags)}`);
  }
  // or()를 여러 번 부르면 모두 만족해야 한다: 낱말마다 어느 칸에든 들어 있어야 찾는다
  for (const word of searchWords(filters.keyword)) {
    const pattern = orIlikePattern(word);
    q = q.or(searchColumns(word).map((column) => `${column}.ilike.${pattern}`).join(','));
  }
  return q;
}

/** Supabase 기본 최대 응답 행 수(1,000)와 같은 값 */
const MAX_ROWS = 1000;

/** 조건 없이 전체를 받을 때 한꺼번에 부르는 쪽 수. 앞쪽을 기다렸다가 다음 쪽을 부르면 첫 화면이 그만큼 늦다 */
const PAGES_AT_ONCE = 2;

/** 필터에 맞는 공개 식당 전체. 한 번에 받을 수 있는 행 수가 있어 나눠서 받는다 */
async function listAll(columns, filters, errorMessage) {
  const getPage = async (page) => {
    const q = applySearchFilters(
      from('restaurants').select(columns).eq('is_verified', true).eq('is_closed', false),
      filters
    );
    const { data } = await run(q.order('id').range(page * MAX_ROWS, (page + 1) * MAX_ROWS - 1), errorMessage);
    return data ?? [];
  };
  const step = Object.values(filters).some(Boolean) ? 1 : PAGES_AT_ONCE;
  const all = [];
  for (let page = 0; ; page += step) {
    const pages = await Promise.all(Array.from({ length: step }, (_, i) => getPage(page + i)));
    all.push(...pages.flat());
    if (pages.at(-1).length < MAX_ROWS) return all;
  }
}

/**
 * [계약] 페이지는 이 객체만 압니다.
 * 자체 서버 이관 시 이 파일만 REST 구현으로 교체하세요.
 */
export const RestaurantApi = {
  /**
   * 내 주변 식당. 필터에 맞는 식당을 모두 받아 이 기기에서 거리를 재고 고른다.
   * 가까운 식당의 번호만 다시 요청하면 그 번호로 위치가 드러나므로, 요청에는 위치에 따라 달라지는 값을 넣지 않는다.
   */
  async listNearby({ lat, lng, filters, radiusMeters = 3000 }) {
    const all = await listAll(RESTAURANT_PUBLIC_COLUMNS, filters, tr('식당을 불러오지 못했습니다.'));
    return all
      .filter((r) => r.lat && r.lng)
      .map((r) => ({ ...r, distance_meters: distanceMeters([lat, lng], [r.lat, r.lng]) }))
      .filter((r) => r.distance_meters <= radiusMeters)
      .sort((a, b) => a.distance_meters - b.distance_meters);
  },

  /**
   * 필터에 맞는 식당 전체의 카드 정보. 지도에 보이는 식당은 이 기기에서 고른다.
   * 보이는 식당 번호만 요청하면 보고 있는 동네가 서버에 드러난다 (listNearby와 같은 이유)
   */
  listAllCards: ({ filters }) => listAll(RESTAURANT_PUBLIC_COLUMNS, filters, tr('식당을 불러오지 못했습니다.')),

  /* [7-c-1b] 인바운드 딥링크용 단건 조회 */
  async getById(id) {
    const { data } = await run(
      from('restaurants')
        .select(RESTAURANT_PUBLIC_COLUMNS)
        .eq('id', id)
        .eq('is_verified', true)
        .eq('is_closed', false)
        .maybeSingle(),
      tr('식당을 불러오지 못했습니다.')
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
      tr('식당을 불러오지 못했습니다.')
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
      tr('식당 목록을 불러오지 못했습니다.')
    );
    return data ?? [];
  },

  /** 사장님이 알린 오늘 영업과 최근 소식 */
  getBoard: (id) => rpc('store_board', { p_store: id }, tr('가게 소식을 불러오지 못했습니다.')),
  /** 오늘 쉬거나 재료가 떨어진 가게. { 식당 번호: 'closed' | 'sold_out' | 'hours' } */
  listOffToday: () => rpc('stores_off_today', undefined, tr('오늘 쉬는 가게를 불러오지 못했습니다.')),

  /**
   * 지도 마커용 경량 조회
   */
  listMarkers({ filters }) {
    return listAll('id, lat, lng, store_name, biz_type, main_menu', filters, tr('지도 정보를 불러오지 못했습니다.'));
  },
};
