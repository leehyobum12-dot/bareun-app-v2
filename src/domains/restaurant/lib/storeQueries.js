// domains/restaurant/lib/storeQueries.js — 홈의 식당 목록과 지도 마커를 받는 요청, 그리고 첫 화면용 미리 받기
import { RestaurantApi } from '../api/restaurant.api';
import { PAGE_SIZE } from '../constants';

/** 아무 조건도 고르지 않은 상태 */
export const NO_FILTERS = { district: null, emd: null, bizType: null, cert: null, avoidTags: null, keyword: null };

export const storesQuery = (filters, userLoc = null) => ({
  queryKey: ['restaurants', filters, userLoc],
  queryFn: ({ pageParam }) =>
    (userLoc
      ? RestaurantApi.listNearby({ lat: userLoc[0], lng: userLoc[1], filters })
      : RestaurantApi.listByFilter({ filters, page: pageParam })),
  initialPageParam: 0,
  // 내 주변은 한 번에 모두 받는다
  getNextPageParam: (last, pages) => (!userLoc && last.length === PAGE_SIZE ? pages.length : undefined),
});

export const markersQuery = (filters) => ({
  queryKey: ['markers', filters],
  queryFn: () => RestaurantApi.listMarkers({ filters }),
});

/*
 * 첫 화면을 빠르게: 화면 코드와 회원 정보를 기다리는 동안 식당을 함께 받고,
 * 다시 온 손님에게는 지난번 목록을 먼저 보여 준 뒤 새 목록으로 바꾼다.
 * 누구에게나 똑같은 공개 식당만 저장한다. 고른 조건, 검색어, 위치는 저장하지 않는다.
 */
const SAVED = 'home-stores-v1';
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

function readSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED));
    return saved?.markers?.length && saved.page?.length && Date.now() - saved.at < KEEP_MS ? saved : null;
  } catch {
    return null;
  }
}

export async function startFirstLoad(queryClient) {
  const stores = storesQuery(NO_FILTERS);
  const markers = markersQuery(NO_FILTERS);
  const saved = readSaved();
  if (saved) {
    // updatedAt을 0으로 두어 오래된 값으로 보고 바로 새로 받게 한다
    queryClient.setQueryData(stores.queryKey, { pages: [saved.page], pageParams: [0] }, { updatedAt: 0 });
    queryClient.setQueryData(markers.queryKey, saved.markers, { updatedAt: 0 });
  }
  const [firstPage, all] = await Promise.all([
    queryClient.fetchInfiniteQuery(stores).then((d) => d.pages[0]),
    queryClient.fetchQuery(markers),
  ]);
  localStorage.setItem(SAVED, JSON.stringify({ at: Date.now(), page: firstPage, markers: all }));
}
