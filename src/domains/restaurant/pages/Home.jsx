// domains/restaurant/pages/Home.jsx
import { Fragment, lazy, Suspense, useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import MobileFrame from '@/shared/ui/MobileFrame';
import BrandMark from '@/shared/ui/BrandMark';
import Dish from '@/shared/ui/Dish';
import EmptyState from '@/shared/ui/EmptyState';
import Button from '@/shared/ui/Button';
import { useToast } from '@/shared/ui/ToastProvider';
import { useAuth } from '@/domains/auth';
import { useAppState } from '@/shared/hooks/useAppState';
import LanguageButton from '@/shared/ui/LanguageButton';
import NoticeBar from '@/shared/ui/NoticeBar';
import { CHAT_ENABLED, ChatDock, ChatDockLocked, ChatDockOff, ChatPanel, chatRegions, useChatStore } from '@/domains/chat';
import { recordAction } from '@/core/lib/usage';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { useMediaQuery, WIDE_SCREEN } from '@/shared/hooks/useMediaQuery';
import { MAX_ROWS, RestaurantApi } from '../api/restaurant.api';
import { useOffToday } from '../hooks/useOffToday';
import { useVisitors } from '../hooks/useVisitors';
import { useCovers } from '../hooks/useCovers';
import { buildAvoidTags, unmappedDiseases, sortKnownAvoidTagsFirst } from '../lib/avoidTags';
import { distanceMeters } from '@/core/utils/distance';
import { sponsorFor } from '@/core/lib/sponsor';
import { HEALTH_INPUT_ENABLED, SPONSOR_SLOT_LIST } from '@/core/config/env';
import SponsorSlot from '@/shared/ui/SponsorSlot';
import ShopSlot from '@/shared/ui/ShopSlot';
import LegalModal from '@/shared/ui/LegalModal';
import { PRIVACY_DOC } from '@/shared/legal/termsContent';
import { DATA_SOURCES_DOC } from '@/shared/legal/dataSources';
import { openDriveNavigation } from '@/core/utils/openLink';
import { suggestKeyword } from '../lib/search';
import { formatDistance } from '../lib/distance';
import { covers, groupByProvince, PROVINCE_AT_ONCE, PROVINCES, regionAt, regionsAround, shortProvince } from '../lib/regions';
import { regionName } from '../lib/regionName';
import { cardsQuery, markersQuery, NO_FILTERS, storesQuery } from '../lib/storeQueries';
import { NEAR_STEPS, useHomeScope } from '../hooks/useHomeScope';
import { menuList } from '@/shared/utils/menu';
import { pickToday } from '../lib/todayPick';
import { useFilterStore } from '../stores/filterStore';
import Icon from '@/shared/ui/Icon';
import './Home.css';
import './Home.mobile.css';
import './Home.desktop.css';
import { preloadTiles } from '../map/preload';
import LocalEntry from '@/domains/local/components/LocalEntry';
import ListSheet, { HANDLE } from '../components/ListSheet';
import RegionPicker from '../components/RegionPicker';
import { ProvinceRows, WhereToEat, WidenNear } from '../components/ScopeCards';
import RestaurantCard from '../components/RestaurantCard';
import StoreCardWait from '../components/desktop/StoreCardWait';
import StoreRow from '../components/mobile/StoreRow';
import StoreRowWait from '../components/mobile/StoreRowWait';
import FoodTable from '../components/mobile/FoodTable';
import FilterMenu from '../components/mobile/FilterMenu';
import FilterGroups from '../components/desktop/FilterGroups';
import Abroad from '@/domains/foreign/components/Abroad';
import AskLink from '@/domains/foreign/components/AskLink';
import InKorea from '@/domains/foreign/components/InKorea';
import FirstDishesDesktop from '@/domains/foreign/components/desktop/FirstDishesDesktop';
import TripHead from '@/domains/foreign/components/TripHead';
import { useTrip } from '@/domains/foreign/lib/trip';
import { useRoute } from '@/domains/route/hooks/useRoute';
import { useStoreBus } from '@/domains/route/hooks/useStoreBus';
import { useStopWalk } from '@/domains/route/hooks/useStopWalk';
import { inRouteArea } from '@/domains/route/lib/areas';
import RouteSheet from '@/domains/route/components/mobile/RouteSheet';
import RoutePanel from '@/domains/route/components/desktop/RoutePanel';
import DetailWait from '../components/DetailWait';
import MapWait from '../components/MapWait';
import RestaurantDetailModal from '../components/RestaurantDetailModal';
import { isTranslated, locale, menuName, placeName, rich, searchKeyword, storeName, tr } from '@/core/i18n';

const loadStoreMap = () => import('../map/StoreMap');
const StoreMap = lazy(loadStoreMap);
loadStoreMap().catch(() => {}); // 식당을 받는 동안 함께 받는다. 실패하면 그릴 때 다시 시도한다

const NO_MARKERS = []; // 매번 새 배열을 만들면 지도 마커를 처음부터 다시 그린다
const PEEK_TITLE = 52;
const ASK_HEIGHT = 356; // 어디에서 찾을지 묻는 칸의 대략의 높이. 지도를 그 위에 맞춘다
// 접은 목록에서 보이는 높이: 제목 + 오늘의 인증 밥상. 휴대폰 글자를 키우면 밥상 칸도 높아진다 (Home.mobile.css의 .today)
const textScale = () => parseFloat(getComputedStyle(document.body).fontSize) / 17;
const todayHeight = () => Math.max(76, 16 + 60 * textScale());
const SHORT_SCREEN = '(max-height: 500px)';

// 광고는 식당 4곳 뒤에 처음, 그다음부터 18곳마다, 많아도 3번. 두 줄 목록에서도 빈칸이 생기지 않게 짝수로 둔다
const SPONSOR_FIRST = 4;
const SPONSOR_EVERY = 18;
const SPONSOR_MAX = 3;
const LOCAL_AFTER = 2; // 동네 손맛 입구는 광고와 붙지 않게 식당 2곳 뒤에 둔다
/** i번째 식당 뒤에 올 광고의 순서(0부터). 없으면 -1 */
const sponsorAfter = (i) => {
  const nth = (i + 1 - SPONSOR_FIRST) / SPONSOR_EVERY;
  return Number.isInteger(nth) && nth >= 0 && nth < SPONSOR_MAX ? nth : -1;
};

const FOREIGN_FEW = 3; // 외국인 홈에 바로 보여 주는 식당 수
const CARDS_STEP = 20; // 기기에서 고른 식당 목록을 한 번에 더 보여 주는 수
const FEW = 5; // 내 주변 식당이 이보다 적으면 더 넓게 볼지 묻는다
const SPOT_STEPS = [3000, 5000, 10000, 20000]; // '이 지역에서 찾기'가 한 번에 찾는 거리(m)
const SPOT_ZOOM = 8.5; // 이보다 멀리서는 여러 시·도가 보여 '이 지역'이 어디인지 알 수 없다

/** 이 지역에서 조건 없이 받아 둔 식당. 검색어를 고치거나 영어 이름을 찾을 때 쓴다 */
const knownStores = (queryClient, regions) => {
  const filters = { ...NO_FILTERS, regions: regions ?? null };
  return queryClient.getQueryData(markersQuery(filters).queryKey) ?? queryClient.getQueryData(cardsQuery(filters).queryKey);
};

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { storeId } = useParams();
  const toast = useToast();

  // [Zustand] 필터 상태 — 컴포넌트 내부에서 호출
  const { search, emd, food, storeKind, cert, viewMode, recent, setSearch, setEmd, setPicks, setViewMode, reset } = useFilterStore();
  const debounced = useDebounce(search, 500);

  // 넓은 화면(PC·가로 태블릿)은 목록과 지도를 나란히, 좁은 화면은 지도 위로 목록을 끌어올린다
  const wide = useMediaQuery(WIDE_SCREEN);
  const short = useMediaQuery(SHORT_SCREEN);
  const listOpen = viewMode === 'list';
  const listScrollRef = useRef(null);
  const feedRef = useRef(null);
  const { mapPicks, clearMapPicks, setRegions: setChatRegions } = useChatStore();

  // [useState] 필터 외 UI 상태
  // 손님이 가입 안내 띠를 닫으면 이 창에서는 다시 보이지 않고, 그 자리를 내용에 돌려준다
  const [dockClosed, setDockClosed] = useState(() => sessionStorage.getItem('chat-dock-closed') === '1');
  const closeDock = () => { sessionStorage.setItem('chat-dock-closed', '1'); setDockClosed(true); };
  const [area, setArea] = useState(null); // 손님이 지도를 움직인 뒤 보이는 식당 { ids, spot }. 전체를 보는 중이면 null
  const [view, setView] = useState(null); // 손님이 지도를 움직여 보고 있는 곳 { center, radius, zoom }
  const [pointed, setPointed] = useState(null); // PC 목록에서 마우스를 올리거나 고른 식당. 지도에서 그 핀을 키워 보여 준다
  const [cardLimit, setCardLimit] = useState(CARDS_STEP);
  const [fitKey, setFitKey] = useState(0);
  const [noMap, setNoMap] = useState(false); // 지도를 그릴 수 없는 기기
  const [mapReady, setMapReady] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const sentinelRef = useRef(null);
  const [openDoc, setOpenDoc] = useState(null); // 처리방침이나 자료 출처 창

  const queryClient = useQueryClient();
  const { scope, setScope, index, indexFailed, retryIndex, near, goNear, locating, regions, widerRegions } = useHomeScope();
  useEffect(() => { if (regions) preloadTiles(regions); }, [regions]);
  useEffect(() => { setChatRegions(chatRegions(scope, regions)); }, [scope, regions, setChatRegions]);
  const typed = debounced.trim();
  // 전국은 식당이 너무 많아, 검색하기 전에는 지역별 식당 수만 보여 준다
  const nationwide = scope?.kind === 'all';
  const national = !scope || (nationwide && !typed);
  const ready = regions !== undefined && !national; // 식당을 받을 수 있는지
  const filters = useMemo(() => ({
    regions: regions ?? null,
    emd: emd !== '전체 동네' ? emd : null,
    food: food.length ? food : null,
    storeKind: storeKind.length ? storeKind : null,
    cert: cert.length ? cert : null,
    avoidTags: buildAvoidTags(user?.healthProfile),
    // 영어로 적은 음식·동네·식당 이름은 한국어로 바꿔 찾는다
    keyword: searchKeyword(typed, knownStores(queryClient, regions)) || null,
  }), [regions, emd, food, storeKind, cert, typed, queryClient, user?.healthProfile]);

  /*
   * [TanStack Query] 식당 목록 — 무한 스크롤
   * - queryKey에 filters 포함 → 필터 변경 시 자동 리페치
   * - 5분 캐시 (staleTime), 2회 재시도 (retry)
   */
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    refetch,
    error,
  } = useInfiniteQuery({ ...storesQuery(filters), enabled: ready && !near });

  const rawRestaurants = useMemo(() => data?.pages.flat() ?? [], [data]);
  // 건강 필터 적용 시 정보 확인된 식당 먼저, 정보 없는 식당은 뒤로 (제외하지 않음)
  const restaurants = useMemo(
    () => (filters.avoidTags ? sortKnownAvoidTagsFirst(rawRestaurants) : rawRestaurants),
    [rawRestaurants, filters.avoidTags],
  );
  // 지도를 움직이면 목록도 지도에 보이는 식당으로 바뀐다. 내 위치나 AI 추천을 보는 동안은 그 목록이 먼저다
  const spot = scope?.kind === 'spot';
  const shownArea = !near && !mapPicks && !national ? area : null;
  const { data: allCards, isError: cardsFailed, refetch: refetchCards } = useQuery({
    ...cardsQuery(filters),
    enabled: ready && (Boolean(near) || (Boolean(shownArea) && (wide || listOpen))),
  });
  // 내 주변: 받은 시·군·구의 식당에서 거리를 재어 고른다. 이 기기 안에서만 한다
  const nearAt = near?.at;
  const nearRadius = near?.radius;
  const byDistance = useCallback((cards) => cards
    .filter((r) => r.lat && r.lng)
    .map((r) => ({ ...r, distance_meters: distanceMeters(nearAt, [r.lat, r.lng]) }))
    .sort((a, b) => a.distance_meters - b.distance_meters), [nearAt]);
  const nearCards = useMemo(() => {
    if (!nearAt || !allCards) return null;
    const cards = byDistance(allCards).filter((r) => r.distance_meters <= nearRadius);
    return filters.avoidTags ? sortKnownAvoidTagsFirst(cards) : cards;
  }, [nearAt, nearRadius, allCards, byDistance, filters.avoidTags]);
  // 가까운 식당이 적으면 더 넓게 볼 때 몇 곳인지 알려 준다
  const [nearest] = NEAR_STEPS;
  const few = nearCards !== null && (nearRadius > nearest || nearCards.length < FEW);
  const { data: widerCards } = useQuery({ ...cardsQuery({ ...filters, regions: widerRegions }), enabled: few });
  const widen = useMemo(() => {
    if (!few || !widerCards) return null;
    const found = byDistance(widerCards);
    const options = NEAR_STEPS.map((radius) => ({ radius, count: found.filter((r) => r.distance_meters <= radius).length }));
    return options.at(-1).count > options[0].count ? options : null;
  }, [few, widerCards, byDistance]);
  const areaCards = useMemo(() => {
    if (!shownArea || !allCards) return null;
    const byId = new Map(allCards.map((r) => [r.id, r]));
    const cards = shownArea.ids.map((id) => byId.get(id)).filter(Boolean);
    return filters.avoidTags ? sortKnownAvoidTagsFirst(cards) : cards;
  }, [shownArea, allCards, filters.avoidTags]);
  // 옮긴 자리에서 찾는 중: 식당이 도착해야 이 자리에 보이는 식당을 안다
  const waitingSpot = spot && !area && !mapPicks;
  // 기기에서 고른 식당. 지난번에 이어 내 주변을 찾는 동안에도 받는 중으로 본다
  const picked = near ? nearCards : areaCards;
  const pickedHere = scope?.kind === 'near' || Boolean(shownArea);
  const list = useMemo(() => {
    if (!pickedHere) {
      return { cards: restaurants, loading: isLoading || waitingSpot, failed: isError, retry: refetch, hasMore: Boolean(hasNextPage), more: fetchNextPage };
    }
    const failed = !picked && (cardsFailed || indexFailed);
    return {
      cards: picked?.slice(0, cardLimit) ?? [],
      loading: !picked && !failed,
      failed,
      retry: indexFailed ? retryIndex : refetchCards,
      hasMore: (picked?.length ?? 0) > cardLimit,
      more: () => setCardLimit((n) => n + CARDS_STEP),
    };
  }, [pickedHere, picked, cardsFailed, indexFailed, retryIndex, refetchCards, cardLimit, restaurants, isLoading, waitingSpot, isError, refetch, hasNextPage, fetchNextPage]);

  const showArea = useCallback((ids, sameSpot = false) => {
    setArea(ids && { ids, spot: sameSpot });
    setCardLimit(CARDS_STEP);
  }, []);
  const onMapMove = useCallback((ids, moved) => {
    showArea(ids);
    setView(moved ?? null);
  }, [showArea]);
  const showWhole = () => { showArea(null); setFitKey((n) => n + 1); };
  const unmapped = unmappedDiseases(user?.healthProfile);
  // 첫 쪽에서만 고른다. 받은 목록 전체에서 고르면 스크롤할 때마다 추천이 바뀐다
  const firstPage = data?.pages[0];
  const closest = near ? nearCards?.[0] : null;
  const pickedToday = useMemo(() => pickToday(firstPage ?? []), [firstPage]);
  const today = near ? closest : pickedToday;

  /*
   * [TanStack Query] 지도 마커 — 별도 쿼리
   * - 식당 목록과 독립적으로 캐싱
   * - 내 주변에서는 거리로 고른 식당을 그대로 지도에 놓으므로 받지 않는다
   */
  const {
    data: loadedMarkers = NO_MARKERS,
    isError: markersError,
    refetch: refetchMarkers,
  } = useQuery({ ...markersQuery(filters), enabled: ready && !near });
  const markers = near ? nearCards ?? NO_MARKERS : national ? NO_MARKERS : loadedMarkers;
  // 새로 받지 못해도 지난 목록이 있으면 그대로 보여 준다
  const markersReady = markers !== NO_MARKERS;
  const markersFailed = !national && !markersReady && (near ? list.failed : markersError);
  // 고른 시·군·구의 동네 이름. 조건 없이 받은 식당에서 모은다
  const oneRegion = scope?.kind === 'region' && Boolean(scope.sigungu);
  const { data: regionStores } = useQuery({ ...markersQuery({ ...NO_FILTERS, regions }), enabled: oneRegion });
  const emds = useMemo(() => [...new Set(oneRegion ? regionStores?.map((s) => s.emd).filter(Boolean) : [])].sort((a, b) => a.localeCompare(b, 'ko')), [oneRegion, regionStores]);

  // 검색 결과가 없으면 비슷한 메뉴나 동네를 권한다
  const suggestion = useMemo(() => {
    if (!filters.keyword || isTranslated() || !markersReady || markers.length) return null; // 권하는 말이 한국어라 다른 언어 화면에는 맞지 않는다
    return suggestKeyword(filters.keyword, knownStores(queryClient, regions) ?? [], emds);
  }, [filters.keyword, markersReady, markers, queryClient, regions, emds]);

  // 오늘 쉬는 가게. 못 불러와도 목록은 그대로 쓴다
  const { data: offToday } = useOffToday();
  // 다녀간 회원 수. 못 불러와도 목록은 그대로 쓴다
  const { data: visitors } = useVisitors();
  // 사장님이 올린 사진. 없거나 못 불러오면 음식 그림을 쓴다
  const { data: photos } = useCovers();

  // 검색이나 필터를 바꾸면 AI 추천 표시를 풀어 새 조건의 식당이 지도에 보이게 한다
  const lastFilters = useRef(filters);
  useEffect(() => {
    if (lastFilters.current === filters) return;
    lastFilters.current = filters;
    clearMapPicks();
    if (spot) return; // 보던 자리를 지키고, 새 식당이 오면 지도가 다시 알린다
    showArea(null);
  }, [filters, spot, clearMapPicks, showArea]);

  // 내려 본 채로 검색이나 필터를 바꾸면 새 결과의 맨 위부터 보여 준다 (휴대폰은 펼친 목록, 넓은 화면은 페이지가 스크롤된다)
  useEffect(() => {
    if (listScrollRef.current) listScrollRef.current.scrollTop = 0;
    else if (feedRef.current?.getBoundingClientRect().top < 0) feedRef.current.scrollIntoView();
  }, [filters, nearAt, area]);

  // 에러 토스트
  useEffect(() => {
    if (isError) toast.error(error?.message || tr('식당을 불러오지 못했습니다.'));
  }, [isError, error, toast]);

  // 스크롤 감지 (헤더 그림자)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /*
   * [7-c-1b] URL → 상세 모달 동기화 (인바운드 딥링크)
   * - /r/:storeId 진입 시 해당 식당의 상세 모달 자동 open
   * - 목록에 있으면 재조회 없이 사용, 없으면(다른 지역/페이지) 단건 조회
   * - 없는 가게이거나 실패하면 알리고 홈 주소로 되돌린다
   */
  const validStoreId = /^\d{1,15}$/.test(storeId ?? '');
  const { data: detail, isError: detailFailed } = useQuery({
    queryKey: ['restaurants', 'detail', storeId],
    queryFn: () => RestaurantApi.getById(storeId),
    enabled: validStoreId,
    initialData: () => list.cards.find(r => String(r.id) === storeId),
  });
  // 누른 식당을 아직 받는 중이면 빈 창을 먼저 연다. 받은 뒤에는 그 창에 내용만 채워 다시 올라오지 않게 한다
  const detailWaiting = validStoreId && detail === undefined && !detailFailed && !location.state?.route;
  const waitedFor = useRef(null);
  useEffect(() => { if (detailWaiting) waitedFor.current = storeId; else if (!storeId) waitedFor.current = null; }, [detailWaiting, storeId]);
  const detailMissing = Boolean(storeId) && (!validStoreId || detail === null);
  useEffect(() => {
    if (!detailMissing && !(storeId && detailFailed)) return;
    toast.error(detailMissing ? tr('식당을 찾을 수 없습니다.') : tr('식당을 불러오지 못했습니다.'));
    navigate('/', { replace: true });
  }, [detailMissing, detailFailed, storeId, navigate, toast]);

  /*
   * [TanStack Query] IntersectionObserver → fetchNextPage
   * - hasNextPage / isFetchingNextPage 자동 관리
   * - 내 주변과 지도에 보이는 식당은 받아 둔 카드를 조금씩 더 그린다
   */
  useEffect(() => {
    if (!sentinelRef.current || !list.hasMore || isFetchingNextPage || list.loading) return;
    const obs = new IntersectionObserver(
      entries => { if (entries[0].isIntersecting) list.more(); },
      { root: wide ? null : listScrollRef.current, rootMargin: '200px' }
    );
    obs.observe(sentinelRef.current);
    return () => obs.disconnect();
  }, [list, isFetchingNextPage, wide]);

  /* 보는 범위 바꾸기. 범위를 바꾸면 움직여 둔 지도와 AI 추천은 잊는다 */
  const changeScope = (next) => {
    clearMapPicks();
    onMapMove(null);
    setScope(next);
  };
  const findNear = async () => {
    if (!(await goNear())) return false;
    clearMapPicks();
    onMapMove(null);
    return true;
  };

  // 옮긴 자리의 식당을 아직 받지 않았으면 '이 지역에서 찾기'를 보여 준다
  const viewRegion = view && view.zoom >= SPOT_ZOOM ? regionAt(index, view.center, NEAR_STEPS[0]) : null;
  const canSearchHere = Boolean(viewRegion) && !mapPicks
    && (near ? distanceMeters(near.at, view.center) > near.radius / 2 : !(regions && covers(regions, viewRegion)));
  const searchHere = () => {
    const radius = SPOT_STEPS.find((step) => step >= view.radius) ?? SPOT_STEPS.at(-1);
    clearMapPicks();
    showArea(null);
    setScope({ kind: 'spot', regions: regionsAround(index, view.center, radius) });
  };

  /*
   * 상세 창은 방문 기록에 한 칸씩 쌓아, 휴대폰 뒤로가기로 창만 닫히게 한다.
   * fromApp: 앱 안에서 연 창 → 닫을 때 한 칸 뒤로. 링크로 바로 들어온 창은 홈 주소로 바꾼다.
   */
  const fromApp = Boolean(location.state?.fromApp);
  // chat: AI 대화도 한 칸으로 쌓는다. 대화에서 연 상세를 닫으면 대화로 돌아온다
  // 지역 고르는 창도 한 칸으로 쌓아, 휴대폰 뒤로가기로 창만 닫히게 한다
  const picking = Boolean(location.state?.pick) && !storeId;
  // browse: 휴대폰에서 음식을 골라 지도와 목록으로 들어간 상태. 한 칸으로 쌓아 뒤로가기로 밥상에 돌아온다
  const browse = Boolean(location.state?.browse);
  const openPicker = (province) => { if (!picking) navigate('/', { state: { pick: true, province, fromApp: true, browse } }); };
  // filter: 휴대폰에서 펼친 조건 묶음(음식, 가게 종류, 인증). 이것도 한 칸이고, 다른 묶음으로 옮길 때는 바꾼다
  const openFilter = (key) => navigate('/', { replace: Boolean(location.state?.filter), state: { filter: key, fromApp: true, browse } });
  const chatOff = useAppState().off.chat; // 관리자가 채팅을 꺼 두면 안내 글이 들어 있다
  const dock = CHAT_ENABLED && !(dockClosed && !user && chatOff === undefined);
  const chatOpen = CHAT_ENABLED && chatOff === undefined && Boolean(user) && Boolean(location.state?.chat);
  const openChat = () => { if (!chatOpen) navigate('/', { state: { chat: true, fromApp: true, browse } }); };
  // 가입해야 쓰는 기능(MEMBER_FEATURES)을 눌렀을 때
  const join = (feature) => navigate('/login', { state: { feature } });
  const openDetail = (id) => {
    // 빠르게 두 번 누르면 같은 상세가 두 칸 쌓여 뒤로가기를 두 번 해야 한다
    if (window.location.pathname === `/r/${id}`) return;
    // PC는 상세를 연 채 지도에서 다른 식당을 누를 수 있다. 그때는 쌓지 않고 바꿔, 닫으면 바로 목록으로 돌아간다
    navigate(`/r/${id}`, { replace: Boolean(storeId), state: { fromApp: !storeId || fromApp, chat: chatOpen, browse } });
  };
  const closeSheet = () => (fromApp ? navigate(-1) : navigate('/', { replace: true }));
  // 앱 안에서 길을 찾는다. 계산은 이 기기에서 하고 내 위치는 보내지 않는다
  // 지도를 그릴 수 없는 기기에서는 가게 위치만 카카오맵에 넘긴다. 경로는 카카오맵이 계산한다
  const openKakao = (r) => openDriveNavigation({ name: r.store_name, lat: r.lat, lng: r.lng });
  const openDirections = (r) => {
    recordAction('directions');
    if (noMap || !inRouteArea([r.lng, r.lat])) return openKakao(r);
    navigate(`/r/${r.id}`, { state: { fromApp: true, route: true, chat: chatOpen, browse } });
  };
  const routeStore = detail && validStoreId && location.state?.route && !noMap && detail.lat && detail.lng && inRouteArea([detail.lng, detail.lat]) ? detail : null;
  const route = useRoute(routeStore);
  const bus = useStoreBus(routeStore, route.mode === 'bus');
  const stopWalk = useStopWalk(routeStore, bus.stop);
  const [focused, setFocused] = useState(null); // 크게 보는 꺾는 곳의 순서
  const focusStep = (i) => setFocused((now) => (now === i ? null : i)); // 다시 누르면 전체 경로로 돌아간다
  const [covered, setCovered] = useState(0);    // 휴대폰에서 길찾기 칸이 가린 높이
  useEffect(() => { setFocused(null); }, [routeStore?.id, route.steps]);
  const mapRoute = useMemo(() => (routeStore ? {
    store: routeStore, goal: [routeStore.lng, routeStore.lat], 
    // 버스를 볼 때는 고른 정류장에서 가게까지 걷는 길을 그린다
    ...(bus.map ? { start: bus.stop ? [bus.stop.lng, bus.stop.lat] : null, line: stopWalk?.line ?? null, mode: 'walk' } : { start: route.start?.at ?? null, line: route.route?.line ?? null, mode: route.mode }),
    steps: route.steps, sights: route.sights, picking: route.picking, focus: focused === null || route.picking ? null : route.steps[focused]?.at ?? null,
    bus: bus.map,
  } : null), [routeStore, route.start, route.route, route.mode, route.steps, route.sights, route.picking, focused, bus.map, bus.stop, stopWalk]);

  const groups = useMemo(() => groupByProvince(index), [index]);
  const pickProvince = (group) => {
    const [only] = group.sigungu;
    if (group.sigungu.length === 1) changeScope({ kind: 'region', province: only.province, sigungu: only.sigungu });
    else if (group.count <= PROVINCE_AT_ONCE) changeScope({ kind: 'region', province: group.province, sigungu: null });
    else openPicker(group.province);
  };

  // 옮긴 자리의 이름: 가운데에서 가장 가까운 식당의 동네
  const spotEmd = useMemo(() => (spot && area ? markers.find((m) => m.id === area.ids[0])?.emd : null), [spot, area, markers]);
  const spotName = spotEmd ? tr('{place} 주변', { place: placeName(spotEmd) }) : tr('지도에서 고른 곳');
  const scopeName = !scope ? tr('지역 고르기')
    : scope.kind === 'near' ? (near ? tr('내 주변 {distance}', { distance: `${near.radius / 1000}km` }) : tr('찾는 중'))
    : nationwide ? tr('전국')
    : spot ? spotName
    : regionName(scope);

  // 목록 제목의 식당 수: 보이는 자리의 식당을 고르는 중이면 그 수, 아니면 지도에 놓은 식당 수(전체)
  const countReady = markersReady && !waitingSpot;
  const count = shownArea ? shownArea.ids.length : markers.length;
  const capped = nationwide && !shownArea && count >= MAX_ROWS; // 전국 검색은 첫 1,000곳만 받는다
  const totalCount = count.toLocaleString(locale());
  const listName = near ? tr('내 주변 식당')
    : shownArea?.spot ? tr('이 자리에')
    : spot ? tr('{place} 식당', { place: spotName })
    : shownArea ? tr('이 지도에')
    : filters.avoidTags ? tr('건강 필터 식당') : tr('{place} 식당', { place: scopeName });

  /*
   * 휴대폰은 어디에서 먹을지 정한 뒤 무엇을 먹을지부터 묻는다 (밥상).
   * 가게 링크로 바로 들어왔거나 AI 추천을 보는 중이거나 전국을 볼 때는 묻지 않는다
   */
  // 외국어로 보는 손님에게는 밥상 대신 외국인 홈을 보여 준다. 지역을 고르기 전에도 나오고, 그 위에 상세를 열 수 있다
  const foreign = !wide && isTranslated();
  const [trip, setTrip] = useTrip();
  const overHome = !storeId || (foreign && fromApp && !location.state?.route);
  const choosing = !wide && (foreign || (Boolean(scope) && !nationwide)) && !browse && !mapPicks && overHome;
  const beforeTrip = choosing && foreign && trip === 'before';
  const enter = (view, chosen) => {
    showWhole();
    setPicks('food', chosen ? [chosen] : []);
    setViewMode(view);
    navigate('/', { state: { browse: true, fromApp: true } });
  };
  // 밥상으로 돌아오면 고르던 조건을 비워 처음부터 다시 고르게 한다
  useEffect(() => { if (choosing) reset(); }, [choosing, reset]);
  // 밥상에서 연 AI가 식당을 추천하면, 대화를 닫은 뒤 그 지도를 이어서 보게 한다
  const showPicks = !wide && Boolean(mapPicks) && !browse && !storeId && !chatOpen && !picking;
  useEffect(() => { if (showPicks) navigate('/', { replace: true, state: { browse: true, fromApp } }); }, [showPicks, fromApp, navigate]);
  const onSearch = (text) => {
    setSearch(text);
    if (!choosing || !text) return;
    if (!scope) setScope({ kind: 'all' });
    setViewMode('list');
    navigate('/', { state: { browse: true, fromApp: true } });
  };

  // 검색·음식·지역·조건 — 휴대폰에서는 지도 위에 떠 있고, 넓은 화면에서는 목록 위에 놓인다
  const controls = (
    <div className="home-controls">
      <div className="search">
        <Icon name="search" size={22} className="search-ico" />
        <input value={search} onChange={e => onSearch(e.target.value)} enterKeyHint="search" maxLength={50} placeholder={tr('식당, 메뉴, 지역 검색')} aria-label={tr('식당 검색')} />
        {search && <button className="search-clear" onClick={() => setSearch('')} aria-label={tr('지우기')}><Icon name="close" size={14} strokeWidth={2.6} /></button>}
      </div>

      <div className="scroll-x filterbar">
        <button type="button" className="locate on" aria-haspopup="dialog" aria-label={tr('보는 지역: {place}. 바꾸기', { place: scopeName })} onClick={() => openPicker()}>
          <Icon name={scope?.kind === 'near' ? 'locate' : nationwide || spot ? 'map' : 'map-pin'} size={18} />
          <span className="locate-label">{scopeName}</span>
          <Icon name="chevron-right" size={16} className="locate-more" />
        </button>
        {choosing && <button type="button" className="m-table-all" onClick={() => enter('map')}><Icon name="map" size={18} />{tr('지도 보기')}</button>}
        {!choosing && oneRegion && emds.length > 1 && (
          <select value={emd} onChange={e => setEmd(e.target.value)} aria-label={tr('동네')}>
            {['전체 동네', ...emds].map(e => <option key={e} value={e}>{placeName(e)}</option>)}
          </select>
        )}
      </div>
      {!national && !choosing && (wide ? <FilterGroups /> : (
        <FilterMenu open={location.state?.filter} count={countReady ? count : null} onOpen={openFilter} onClose={closeSheet} />
      ))}
    </div>
  );

  const diseases = user?.healthProfile?.diseases ?? [];
  const sponsor = sponsorFor(user); // 'google' | 'shop' | null
  const sponsorSlot = (i) => {
    const nth = sponsorAfter(i);
    if (!sponsor || nth < 0 || i + 1 >= list.cards.length) return null;
    return sponsor === 'shop' ? <ShopSlot from={nth} /> : <SponsorSlot slot={SPONSOR_SLOT_LIST} />;
  };
  const guideFirst = diseases.length > 0 || Boolean(sponsor) || (HEALTH_INPUT_ENABLED && !user);
  const guide = (
    <section className="guide">
      <h2 className="guide-title">
        {diseases.length > 0
          ? rich('{name}님께 맞는 <br>밥상을 골라 보세요', { name: user?.name })
          : rich('오늘은 어떤 <br>밥상이 좋으세요?')}
      </h2>
      {diseases.length > 0 && (
        <div className="guide-tags">
          <span className="guide-tags-label">{tr('나의 건강 필터')}</span>
          {diseases.map(d => <span key={d} className="guide-tag">{tr(d)}</span>)}
        </div>
      )}
      <p className="guide-note">
        {sponsor && <button type="button" className="guide-policy" onClick={() => setOpenDoc(PRIVACY_DOC)}>{tr('개인정보 처리방침')}</button>}
        {diseases.length > 0
          ? tr('피할 음식으로 확인된 식당은 빼고 보여드려요. 정보가 없는 식당은 거르지 못하니 가게에 확인해 주세요.')
          : tr('정부·지자체가 지정한 식당을 보여드려요. 나트륨 수치는 추정값이에요.')}
        {unmapped.length > 0 && tr(' {unmapped}은(는) 아직 기준이 없어 필터에 반영되지 않아요.', { unmapped: unmapped.map((d) => tr(d)).join('·') })}
      </p>
      {wide && (
        <div className="guide-picks">
          <button type="button" className="guide-join" onClick={() => navigate('/today')}>
            <Icon name="shuffle" size={18} />{tr('오늘 여기 어때요 · 3곳 뽑기')}
          </button>
          <button type="button" className="guide-join" onClick={() => navigate('/menu')}>
            <Icon name="utensils" size={18} />{tr('메뉴 투표 · 돌리기')}
          </button>
          {isTranslated() && <>
            <button type="button" className="guide-join" onClick={() => navigate('/abroad')}><Icon name="globe" size={18} />{tr('해외 한식당')}</button>
            <button type="button" className="guide-join" onClick={() => navigate('/order')}><Icon name="message" size={18} />{tr('한국어로 주문하기')}</button>
          </>}
        </div>
      )}
      {wide && isTranslated() && <FirstDishesDesktop onFood={(name) => (national ? openPicker() : setPicks('food', [name]))} />}
      {HEALTH_INPUT_ENABLED && !user && (
        <button type="button" className="guide-join" onClick={() => join('health')}>
          <Icon name="heart" size={18} />{tr('내 건강에 맞게 보기')}<Icon name="chevron-right" size={18} />
        </button>
      )}
    </section>
  );
  const ItemWait = wide ? StoreCardWait : StoreRowWait;
  const StoreItem = wide ? RestaurantCard : StoreRow; // PC와 휴대폰은 목록 모양이 다르다
  const inSight = Boolean(shownArea) && (shownArea.spot || !spot); // '이 지도에 있는 식당'처럼 전체의 일부를 보는 중
  const filtered = Boolean(filters.keyword || filters.emd || filters.food || filters.storeKind || filters.cert);
  // 맞는 식당이 없을 때: 고칠 수 있는 말, 전국, 다른 지역 순으로 다음 할 일을 권한다
  const noMatch = filters.keyword ? (
    <EmptyState title={tr('\'{keyword}\' 검색 결과가 없어요', { keyword: typed })}
      description={suggestion ? tr('혹시 이 말을 찾으셨나요?') : nationwide ? tr('낱말을 줄이거나 다른 말로 검색해 보세요.') : tr('{place}에는 없어요. 다른 지역도 찾아볼까요?', { place: scopeName })}
      actionLabel={suggestion ? tr('\'{suggestion}\' 검색하기', { suggestion }) : nationwide ? tr('검색어 지우기') : tr('전국에서 찾기')}
      onAction={() => (suggestion ? setSearch(suggestion) : nationwide ? reset() : changeScope({ kind: 'all' }))} />
  ) : filtered ? (
    <EmptyState title={tr('조건에 맞는 식당이 없어요')} description={tr('동네를 바꾸거나 건강 필터를 확인해 보세요.')}
      actionLabel={tr('조건 모두 지우기')} onAction={reset} />
  ) : near ? (
    <EmptyState title={tr('{distance} 안에 인증 식당이 없어요', { distance: `${near.radius / 1000}km` })} description={tr('가실 곳의 지역을 골라 미리 찾아보세요.')}
      actionLabel={tr('지역 고르기')} onAction={() => openPicker()} />
  ) : (
    <EmptyState title={tr('아직 식당이 없는 지역이에요')} description={tr('다른 지역을 골라 보세요.')}
      actionLabel={tr('지역 고르기')} onAction={() => openPicker()} />
  );
  const ask = !scope && <WhereToEat locating={locating} onNear={findNear} onPick={() => openPicker()} />;
  const provinces = indexFailed ? (
    <EmptyState title={tr('지역 목록을 불러오지 못했어요.')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')}
      actionLabel={tr('다시 시도')} onAction={() => retryIndex()} />
  ) : <ProvinceRows groups={groups} onPick={pickProvince} />;
  const feed = (
    <>
      {national ? (
        <div className="feed" ref={feedRef}>
          {ask}
          {wide && !ask && <div className="feed-head"><h2>{tr('지역을 골라 주세요')}</h2></div>}
          {provinces}
        </div>
      ) : <div className="feed" ref={feedRef}>
        {wide && <div className="feed-head">
          <h2>{inSight ? tr('{listName} 있는 식당', { listName }) : listName}</h2>
          {countReady && !list.loading && (
            <span>{near ? tr('가까운 순 · {totalCount}곳', { totalCount }) : capped ? tr('{totalCount}곳 이상', { totalCount }) : shownArea ? tr('{totalCount}곳', { totalCount }) : tr('총 {totalCount}곳', { totalCount })}</span>
          )}
        </div>}
        {widen && <WidenNear options={widen} radius={near.radius} onChange={(radius) => { setCardLimit(CARDS_STEP); setScope({ kind: 'near', radius }); }} />}
        {inSight && count > 0 && (
          <button type="button" className="feed-whole" onClick={showWhole}>
            {shownArea.spot ? tr('같은 자리에 있는 식당이에요') : tr('지도를 움직이면 목록도 바뀌어요')}<b>{tr('전체 보기')}</b>
          </button>
        )}

        {spot && markersReady && !markers.length ? noMatch : shownArea && count === 0 && !spot ? (
          <EmptyState title={tr('이 지도 안에는 맞는 식당이 없어요')} description={tr('지도를 옮기거나 축소해 보세요.')}
            actionLabel={tr('전체 식당 보기')} onAction={showWhole} />
        ) : list.loading ? (
          <>{[0, 1, 2, 3].map(i => <ItemWait key={i} />)}</>
        ) : list.failed && list.cards.length === 0 ? (
          <EmptyState title={tr('식당을 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')}
            actionLabel={tr('다시 시도')} onAction={() => list.retry()} />
        ) : list.cards.length === 0 ? (
          noMatch
        ) : (
          list.cards.map((r, i) => (
            <Fragment key={r.id}>
              <StoreItem restaurant={r} off={offToday?.[r.id]} photo={photos?.[r.id]} visitors={visitors?.[r.id]}
                showDistance={Boolean(near)} healthFilterActive={Boolean(filters.avoidTags)}
                onOpen={openDetail} onDirections={openDirections} onPoint={wide ? setPointed : undefined} />
              {sponsorSlot(i)}
              {!filters.keyword && i + 1 === Math.min(LOCAL_AFTER, list.cards.length) && <LocalEntry />}
            </Fragment>
          ))
        )}

        {!shownArea && isFetchingNextPage && <ItemWait />}
        {list.hasMore && !list.loading && <div ref={sentinelRef} className="feed-sentinel" />}
        {!list.hasMore && !list.loading && list.cards.length > 0 && <p className="feed-end">{tr('마지막 식당이에요')}</p>}
      </div>}

      <p className="disclaimer">
        {tr('본 서비스는 공공데이터 기반 필터링 정보이며, 의학적 진단·처방을 대신할 수 없습니다. 취식 전 담당 의사와 상의하십시오.')}
        <button type="button" onClick={() => setOpenDoc(DATA_SOURCES_DOC)}>{tr('식당 정보 출처')}</button>
        <button type="button" onClick={() => navigate('/help')}>{tr('신고 · 문의')}</button>
      </p>
      {!user && (
        <button type="button" className="owner-join" onClick={() => join('owner')}>
          {tr('사장님이신가요?')}<b>{tr('가게 등록하기')}</b>
        </button>
      )}
    </>
  );

  // 좌표가 없는 식당은 지도에 놓을 수 없다
  const mapStores = useMemo(() => (mapPicks ?? markers).filter((m) => m.lat && m.lng), [mapPicks, markers]);
  // 식당을 찾는 중에는 찾은 결과만 보이게 오늘의 밥상을 접는다
  const searching = Boolean(filters.keyword || filters.emd || filters.food || filters.storeKind || filters.cert);
  const showToday = !wide && !short && !searching && Boolean(today) && markers.length > 0;
  const asking = !wide && !scope;
  const peek = asking ? ASK_HEIGHT : showToday ? PEEK_TITLE + todayHeight() + 16 : PEEK_TITLE;
  // 목록을 숨겨도 지도는 접은 목록에 맞춘 자리를 지킨다(mapPadding). 숨기거나 올릴 때 보던 지도가 튀지 않는다
  const lifted = viewMode === 'hidden' && !asking ? HANDLE : peek;
  // 휴대폰은 위쪽 검색·필터와 아래쪽 목록만큼 비워서 맞춘다. 넓은 화면은 지도를 가리는 것이 없다
  const mapPadding = useMemo(() => {
    if (routeStore && !wide) return { top: 40, right: 64, bottom: covered + 40, left: 40, cover: covered };
    if (wide) return { top: 60, right: 60, bottom: 60, left: 60 };
    if (asking) return { top: 24, right: 24, bottom: peek + 30, left: 24, cover: peek };
    const bottom = peek;
    const gap = mapPicks ? 84 : 24; // 추천 안내 단추 자리
    return short // 가로로 든 휴대폰: 검색·필터가 한 줄
      ? { top: 80, right: 70, bottom: bottom + gap, left: 40, cover: bottom, coverTop: 64 }
      : { top: 142, right: 40, bottom: bottom + gap, left: 40, cover: bottom, coverTop: 112 };
  }, [wide, short, asking, mapPicks, peek, routeStore, covered]);
  // 지도를 다시 맞출 때를 정한다: 조건, 추천, 내 위치, '전체 보기'가 바뀔 때
  const mapView = JSON.stringify([fitKey, filters, mapPicks?.map((p) => p.id), Boolean(near)]);
  // 전국 화면의 시·도 이름표. 지도에 놓을 자리를 모르는 시·도는 목록에만 나온다
  const provinceMarkers = useMemo(() => (national && groups.length ? groups.filter((g) => PROVINCES[g.province]).map((g) => ({
    key: g.province, name: placeName(shortProvince(g.province)), count: g.count.toLocaleString(locale()), weight: g.count, at: PROVINCES[g.province].at,
  })) : null), [national, groups]);
  // 식당을 받기 전에 보여 줄 곳: 고른 지역의 범위
  const start = useMemo(() => {
    const boxes = scope?.kind === 'region' ? index.filter((r) => r.west !== null && covers([scope], r)) : [];
    return boxes.length ? [[Math.min(...boxes.map((r) => r.west)), Math.min(...boxes.map((r) => r.south))], [Math.max(...boxes.map((r) => r.east)), Math.max(...boxes.map((r) => r.north))]] : null;
  }, [scope, index]);
  const openSpot = (ids) => {
    showArea(ids, true);
    if (!wide) setViewMode('list');
  };

  const listTitle = national ? tr('지역을 누르면 식당이 보여요') : !countReady ? listName
    : capped ? tr('{listName} {totalCount}곳 이상', { listName, totalCount }) : tr('{listName} {totalCount}곳', { listName, totalCount });
  const todayCard = showToday && (
    <div className="today-row">
      <button type="button" className="today" onClick={() => openDetail(today.id)}>
        <span className="today-dish"><Dish store={today} /></span>
        <span className="today-text">
          <em>{near ? tr('가장 가까운 인증 식당') : tr('오늘의 인증 밥상')}</em>
          <strong>{storeName(today.store_name)}</strong>
          <small>{[menuName(menuList(today.main_menu)[0]), near ? formatDistance(today.distance_meters) : today.emd && placeName(today.emd)].filter(Boolean).join(' · ')}</small>
        </span>
        <Icon name="chevron-right" size={22} />
      </button>
      <button type="button" className="today-draw" onClick={() => navigate('/today')} aria-label={tr('오늘 여기 어때요. 식당 3곳 뽑기')}><Icon name="shuffle" size={22} />{tr('3곳 뽑기')}</button>
    </div>
  );

  // 외국인 홈: 여행 전에는 해외 한식당을, 한국에서는 고른 지역의 식당 몇 곳을 바로 보여 준다
  const foreignHome = choosing && foreign && (
    <div className="fr-home">
      {beforeTrip ? <Abroad /> : (
        <InKorea title={national ? null : listName} onFood={(name) => (national ? openPicker() : enter('list', name))} onAll={national || !list.cards.length ? null : () => enter('list')}>
          {national ? ask || <Button block variant="soft" onClick={() => openPicker()}><Icon name="map-pin" size={20} />{tr('지역 고르기')}</Button>
            : list.loading ? [0, 1, 2].map((i) => <StoreRowWait key={i} />)
            : list.failed ? <EmptyState title={tr('식당을 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => list.retry()} />
            : list.cards.length === 0 ? noMatch
            : list.cards.slice(0, FOREIGN_FEW).map((r) => (
              <StoreRow key={r.id} restaurant={r} off={offToday?.[r.id]} photo={photos?.[r.id]} visitors={visitors?.[r.id]}
                showDistance={Boolean(near)} healthFilterActive={Boolean(filters.avoidTags)} onOpen={openDetail} onDirections={openDirections} />
            ))}
        </InKorea>
      )}
      <AskLink />
      {!user && <button type="button" className="owner-join" onClick={() => join('owner')}>{tr('사장님이신가요?')}</button>}
    </div>
  );

  return (
    <MobileFrame as="main" wide>
      <div className={`home ${wide ? 'home--split' : 'home--map'} ${dock ? 'home--chat' : ''} ${mapPicks ? 'home--picks' : ''} ${routeStore ? 'home--route' : ''}`} style={wide ? undefined : { '--peek-h': `${lifted}px` }}>
        <header className={`home-header ${scrolled ? 'scrolled' : ''}`}>
          <div className="brand">
            <BrandMark size={38} />
            <div><h1>{tr('바른인증식당')}</h1><em>{tr('어디서 드시든, 안심되는 밥상')}</em></div>
          </div>
          {/* 로그인한 손님은 휴대폰에서 자리가 좁아 마이페이지에서 바꾼다 */}
          {(!user || wide) && <LanguageButton full={wide} />}
          {user
            ? <button className="home-mypage" onClick={() => navigate('/mypage')}><Icon name="user" size={18} />{tr('마이페이지')}</button>
            : <button className="home-mypage" onClick={() => join()}><Icon name="user" size={18} />{tr('로그인')}</button>}
        </header>
        <NoticeBar />

        {/* ── 넓은 화면의 목록 ── */}
        {wide && (
          <div className="home-list">
            {guide}
            {scope && controls}
            {feed}
          </div>
        )}

        {/* ── 지도 ── 마커를 누르면 바로 가게 상세가 열림 */}
        <div className={`map-stage ${choosing ? 'map-stage--table' : ''}`}>
          {choosing && foreign && <TripHead trip={trip} onTrip={setTrip} />}
          {!wide && (scope || choosing) && !beforeTrip && controls}
          {choosing && (foreign ? foreignHome : <FoodTable onFood={(name) => enter('list', name)} onDraw={() => navigate('/today')} onMenu={() => navigate('/menu')} />)}
          {!choosing && !noMap && (
            <Suspense fallback={null}>
              <StoreMap stores={mapStores} start={start} places={provinceMarkers} selectedId={storeId ?? pointed} position={nearAt} radius={nearRadius}
                fit={Boolean(mapPicks) || (!near && !spot && !national)} fitKey={mapView} padding={mapPadding} allNames={Boolean(mapPicks)}
                bottom={wide ? 0 : routeStore ? covered : lifted} route={mapRoute} onPick={route.pick} locating={locating} onLocate={findNear} onOpen={openDetail} onPlace={(key) => pickProvince(groups.find((g) => g.province === key))} onView={onMapMove} onSpot={openSpot} onUnavailable={() => setNoMap(true)} onReady={setMapReady} />
            </Suspense>
          )}
          {!choosing && !noMap && <MapWait done={mapReady} />}
          {choosing ? null : noMap ? (
            <div className="map-notice" role="status">
              <p>{tr('이 기기에서는 지도를 보여드릴 수 없어요. 식당은 목록에서 찾아 주세요.')}</p>
              {!wide && scope && <Button size="sm" onClick={() => setViewMode('list')}>{tr('목록 보기')}</Button>}
            </div>
          ) : markersFailed ? (
            <div className="map-notice" role="alert">
              <p>{tr('식당 위치를 불러오지 못했어요.')}</p>
              <Button size="sm" onClick={() => (near ? list.retry() : refetchMarkers())}>{tr('다시 시도')}</Button>
            </div>
          ) : markersReady && markers.length === 0 && !mapPicks && !canSearchHere && (!near || !widen) && (
            <div className="map-notice" role="status">
              <p>{filters.keyword ? tr('\'{keyword}\' 검색 결과가 없어요.', { keyword: typed }) : filtered ? tr('조건에 맞는 식당이 없어요.') : near ? tr('{distance} 안에 인증 식당이 없어요', { distance: `${near.radius / 1000}km` }) : tr('아직 식당이 없는 지역이에요')}</p>
              {suggestion && <Button size="sm" onClick={() => setSearch(suggestion)}>{tr('\'{suggestion}\' 검색하기', { suggestion })}</Button>}
              {filters.keyword && !nationwide && !suggestion && <Button size="sm" onClick={() => changeScope({ kind: 'all' })}>{tr('전국에서 찾기')}</Button>}
              {filtered
                ? <Button size="sm" variant="ghost" onClick={reset}>{tr('조건 모두 지우기')}</Button>
                : <Button size="sm" onClick={() => openPicker()}>{tr('지역 고르기')}</Button>}
            </div>
          )}
          {/* 옮긴 자리의 식당은 손님이 누를 때만 받는다. 지도를 움직일 때마다 받으면 느리고, 보던 목록이 사라진다 */}
          {canSearchHere && !asking && !choosing && (
            <button type="button" className="search-here" onClick={searchHere}><Icon name="refresh" size={18} />{tr('이 지역에서 찾기')}</button>
          )}
          {/* AI가 추천한 식당만 지도에 남아 있을 때, 전체로 돌아가는 길을 늘 보여 준다 */}
          {mapPicks && (
            <button type="button" className="picks-pill" onClick={clearMapPicks}>
              {tr('AI 추천 {picks}곳만 표시 중', { picks: mapPicks.length })}<b>{tr('전체 보기')}</b>
            </button>
          )}
          {routeStore || choosing ? null : asking ? ask : !wide && (
            <ListSheet view={viewMode} onChange={setViewMode}
              peek={peek} title={listTitle} preview={todayCard} scrollRef={listScrollRef}>
              {/* 건강 필터나 광고 안내가 있을 때만 위에 두고, 아니면 식당부터 보여 준다 */}
              {guideFirst && guide}
              {feed}
              {!guideFirst && guide}
            </ListSheet>
          )}
        </div>

        {/* ── AI 채팅 ── */}
        {chatOpen && <ChatPanel avoidTags={filters.avoidTags} diseases={diseases} onOpenStore={openDetail} onClose={closeSheet} />}
        {dock && (chatOff !== undefined ? <ChatDockOff message={chatOff} /> : user ? <ChatDock onOpen={openChat} /> : <ChatDockLocked onJoin={() => join('chat')} onClose={closeDock} />)}
      </div>
      <footer className="home-footer" aria-label={tr('사이트 안내')}>
        <a href="/intro">{tr('서비스 소개')}</a>
        <a href="/guide">{tr('식당 정보 가이드')}</a>
        <a href="/abroad">{tr('해외 한식당')}</a>
        <a href="/privacy">{tr('개인정보처리방침')}</a>
        <a href="/terms">{tr('서비스 이용약관')}</a>
        <a href="/help">{tr('문의 · 신고')}</a>
      </footer>

      {picking && (
        <RegionPicker regions={index} failed={indexFailed} onRetry={retryIndex} scope={scope} recent={recent} province={location.state.province} locating={locating}
          onNear={async () => { if (await findNear()) closeSheet(); }}
          onPick={({ province, sigungu }) => { changeScope({ kind: 'region', province, sigungu: sigungu ?? null }); closeSheet(); }}
          onAll={() => { changeScope({ kind: 'all' }); if (foreign) navigate('/', { replace: true, state: { browse: true, fromApp: true } }); else closeSheet(); }}
          onClose={closeSheet} />
      )}

      {openDoc && <LegalModal doc={openDoc} onClose={() => setOpenDoc(null)} />}

      {routeStore && (wide
        ? <RoutePanel store={routeStore} route={route} bus={bus} stopWalk={stopWalk} focused={focused} onFocus={focusStep} onClose={closeSheet} onNavigate={() => openKakao(routeStore)} />
        : <RouteSheet store={routeStore} route={route} bus={bus} stopWalk={stopWalk} focused={focused} onFocus={focusStep} onCover={setCovered} onClose={closeSheet} onNavigate={() => openKakao(routeStore)} />
      )}

      {detailWaiting && <DetailWait onClose={closeSheet} />}
      {detail && validStoreId && !routeStore && (
        <RestaurantDetailModal
          key={detail.id}
          restaurant={detail}
          opened={waitedFor.current === String(detail.id)}
          avoidTags={filters.avoidTags}
          diseases={diseases}
          sponsor={sponsor}
          onClose={closeSheet}
          onDirections={openDirections}
          onJoin={(feature = 'save') => navigate('/login', { state: { feature, storeId: detail.id } })}
        />
      )}
    </MobileFrame>
  );
}