// domains/restaurant/lib/storeQueries.js — 홈의 식당 목록과 지도 마커를 받는 요청, 그리고 첫 화면용 미리 받기
import { RestaurantApi } from '../api/restaurant.api';
import { PAGE_SIZE } from '../constants';
import { readScope } from './savedScope';

/** 아무 조건도 고르지 않은 상태. regions는 볼 지역들이고, null이면 전국이다 */
export const NO_FILTERS = { regions: null, emd: null, food: null, storeKind: null, cert: null, avoidTags: null, keyword: null };

/** 고른 지역의 목록을 20곳씩 */
export const storesQuery = (filters) => ({
  queryKey: ['restaurants', filters],
  queryFn: ({ pageParam }) => RestaurantApi.listByFilter({ filters, page: pageParam }),
  initialPageParam: 0,
  getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
});

/** 지도에 놓을 식당 전체 */
export const markersQuery = (filters) => ({
  queryKey: ['markers', filters],
  queryFn: () => RestaurantApi.listMarkers({ filters }),
});

/** 식당 전체의 카드 정보. 내 주변과 지도에 보이는 식당을 기기에서 고를 때 쓴다 */
export const cardsQuery = (filters) => ({
  queryKey: ['restaurants', 'cards', filters],
  queryFn: () => RestaurantApi.listAllCards({ filters }),
});

export const regionsQuery = {
  queryKey: ['regions'],
  queryFn: RestaurantApi.listRegions,
  staleTime: 60 * 60 * 1000,
};

/*
 * 첫 화면을 빠르게: 화면 코드와 회원 정보를 기다리는 동안 식당을 함께 받고,
 * 다시 온 손님에게는 지난번 목록을 먼저 보여 준 뒤 새 목록으로 바꾼다.
 * 손님이 직접 고른 지역의 공개 식당만 저장한다. 내 주변을 볼 때 받은 식당, 고른 조건, 검색어, 위치는 저장하지 않는다.
 */
const SAVED = 'home-stores-v2';
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

function readSaved() {
  try {
    localStorage.removeItem('home-stores-v1'); // 지역을 나누기 전에 저장한 전체 목록
    const saved = JSON.parse(localStorage.getItem(SAVED));
    return saved && Date.now() - saved.at < KEEP_MS ? saved : null;
  } catch {
    return null;
  }
}

const sameRegion = (a, b) => a.province === b.province && a.sigungu === b.sigungu;

export async function startFirstLoad(queryClient) {
  const { scope } = readScope();
  const region = scope?.kind === 'region' ? { province: scope.province, sigungu: scope.sigungu } : null;
  const filters = { ...NO_FILTERS, regions: region && [region] };
  const stores = storesQuery(filters);
  const markers = markersQuery(filters);
  const saved = readSaved();
  // updatedAt을 0으로 두어 오래된 값으로 보고 바로 새로 받게 한다
  if (saved?.regions?.length) queryClient.setQueryData(regionsQuery.queryKey, saved.regions, { updatedAt: 0 });
  if (region && saved?.stores && sameRegion(saved.stores.region, region)) {
    queryClient.setQueryData(stores.queryKey, { pages: [saved.stores.page], pageParams: [0] }, { updatedAt: 0 });
    queryClient.setQueryData(markers.queryKey, saved.stores.markers, { updatedAt: 0 });
  }
  const [regions, page, all] = await Promise.all([
    queryClient.fetchQuery(regionsQuery),
    region && queryClient.fetchInfiniteQuery(stores).then((d) => d.pages[0]),
    region && queryClient.fetchQuery(markers),
  ]);
  localStorage.setItem(SAVED, JSON.stringify({ at: Date.now(), regions, stores: region && { region, page, markers: all } }));
}
