// src/domains/restaurant/api/restaurant.api.js

import { from, rpc, run } from '@/core/lib/api';
import { PAGE_SIZE, RESTAURANT_PUBLIC_COLUMNS } from '../constants';
import { searchColumns, searchWords, spellings } from '../lib/search';
import { orIlikePattern, orArrayLiteral } from '@/shared/utils/postgrestSearch';
import { tr } from '@/core/i18n';

/**
 * 고른 지역들의 조건. '중구'처럼 여러 도시에 있는 이름이 있어 시·도와 늘 함께 비교한다.
 * regions: [{ province, sigungu }] sigungu가 없으면 시·도 전체
 */
function regionConditions(regions) {
  const byProvince = new Map();
  for (const { province, sigungu } of regions) {
    byProvince.set(province, [...(byProvince.get(province) ?? []), sigungu]);
  }
  return [...byProvince].map(([province, names]) => (names.some((name) => !name)
    ? `province.eq.${province}`
    : `and(province.eq.${province},sigungu.in.(${names.map((name) => `"${name}"`).join(',')}))`)).join(',');
}

/**
 * 지역·음식·가게 종류·인증·회피 태그·키워드 필터 공통 적용.
 * 음식·가게 종류·인증은 여러 개일 수 있다. 같은 묶음에서는 하나만 맞아도 되고, 묶음끼리는 모두 맞아야 한다.
 * 사용자 입력은 LIKE 와일드카드와 or() 구분자로 해석되지 않게 이스케이프한다.
 */
function applySearchFilters(q, filters) {
  if (filters.regions) q = q.or(regionConditions(filters.regions));
  if (filters.emd) q = q.eq('emd', filters.emd);
  if (filters.food) q = q.in('food_kind', filters.food);
  if (filters.storeKind) q = q.in('store_kind', filters.storeKind);
  if (filters.cert) q = q.or(filters.cert.map((c) => `certs.ilike.${orIlikePattern(c)}`).join(','));
  if (filters.avoidTags?.length) {
    q = q.or(`avoid_tags.is.null,avoid_tags.not.ov.${orArrayLiteral(filters.avoidTags)}`);
  }
  // or()를 여러 번 부르면 모두 만족해야 한다: 낱말마다 어느 칸에든 들어 있어야 찾는다
  for (const word of searchWords(filters.keyword)) {
    q = q.or(spellings(word).flatMap((same) => searchColumns(same).map((column) => `${column}.ilike.${orIlikePattern(same)}`)).join(','));
  }
  return q;
}

/** Supabase 기본 최대 응답 행 수(1,000)와 같은 값 */
export const MAX_ROWS = 1000;

/** 지역 말고 다른 조건이 없을 때 한꺼번에 부르는 쪽 수. 앞쪽을 기다렸다가 다음 쪽을 부르면 첫 화면이 그만큼 늦다 */
const PAGES_AT_ONCE = 2;

/**
 * 필터에 맞는 공개 식당 전체. 한 번에 받을 수 있는 행 수가 있어 나눠서 받는다.
 * 지역을 정하지 않은 전국 검색은 결과가 수만 곳일 수 있어 첫 쪽만 받는다
 */
async function listAll(columns, filters, errorMessage) {
  const getPage = async (page) => {
    const q = applySearchFilters(
      from('restaurants').select(columns).eq('is_verified', true).eq('is_closed', false),
      filters
    );
    const { data } = await run(q.order('id').range(page * MAX_ROWS, (page + 1) * MAX_ROWS - 1), errorMessage);
    return data ?? [];
  };
  if (!filters.regions) return getPage(0);
  if (!filters.regions.length) return []; // 가까운 곳에 식당이 있는 지역이 없다
  const { regions: _, ...others } = filters;
  const step = Object.values(others).some(Boolean) ? 1 : PAGES_AT_ONCE;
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
  /** 시·군·구마다 공개 식당 수와 식당이 있는 범위 */
  listRegions: () => rpc('store_regions', undefined, tr('지역 목록을 불러오지 못했습니다.')),

  /**
   * 고른 지역에서 필터에 맞는 식당 전체의 카드 정보. 내 주변 식당과 지도에 보이는 식당은 이 기기에서 고른다.
   * 가까운 식당의 번호만 다시 요청하면 그 번호로 위치가 드러나므로, 요청에는 시·군·구보다 자세한 것을 넣지 않는다.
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

  /** 사장님이 알린 오늘 영업과 최근 소식, 공공 자료의 영업시간과 가격, 손님이 알려 준 메뉴 */
  getBoard: (id) => rpc('store_board', { p_store: id }, tr('가게 소식을 불러오지 못했습니다.')),
  getDataDates: () => rpc('data_dates', undefined, tr('자료 날짜를 불러오지 못했습니다.')),
  getEvents: (id) => rpc('store_events_now', { p_store: id }, tr('가게 소식을 불러오지 못했습니다.')),
  /** 행사가 있는 가게. { 식당 번호: 행사 } */
  listEvents: () => rpc('stores_with_events', undefined, tr('가게 소식을 불러오지 못했습니다.')),
  /** 손님이 메뉴와 가격 알려 주기. [{ name, price }], price가 null이면 내가 알려 준 것을 지운다 */
  tellHours: (id, { hours = null, closed = null }) => rpc('tell_hours', { p_store: id, p_hours: hours, p_closed: closed }, tr('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  tellMenu: (id, tips) => rpc('tell_menu', { p_store: id, p_tips: tips }, tr('메뉴와 가격을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  /** 오늘 쉬거나 재료가 떨어진 가게. { 식당 번호: 'closed' | 'sold_out' | 'hours' } */
  listOffToday: () => rpc('stores_off_today', undefined, tr('오늘 쉬는 가게를 불러오지 못했습니다.')),
  listVisitors: () => rpc('store_visitors', undefined, tr('다녀간 회원 수를 불러오지 못했습니다.')),

  /**
   * 지도 마커용 경량 조회
   */
  listMarkers({ filters }) {
    return listAll('id, lat, lng, store_name, biz_type, main_menu, emd, est_sodium_mg', filters, tr('지도 정보를 불러오지 못했습니다.'));
  },
};
