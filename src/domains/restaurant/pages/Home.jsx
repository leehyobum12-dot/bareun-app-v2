// domains/restaurant/pages/Home.jsx
import { Fragment, useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import MobileFrame from '@/shared/ui/MobileFrame';
import BrandMark from '@/shared/ui/BrandMark';
import Dish from '@/shared/ui/Dish';
import EmptyState from '@/shared/ui/EmptyState';
import { SkeletonCard } from '@/shared/ui/Skeleton';
import Button from '@/shared/ui/Button';
import { useToast } from '@/shared/ui/ToastProvider';
import { useAuth } from '@/domains/auth';
import { useAppState } from '@/shared/hooks/useAppState';
import NoticeBar from '@/shared/ui/NoticeBar';
import { CHAT_ENABLED, ChatDock, ChatDockLocked, ChatDockOff, ChatPanel, useChatStore } from '@/domains/chat';
import { recordAction } from '@/core/lib/usage';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { useMediaQuery, WIDE_SCREEN } from '@/shared/hooks/useMediaQuery';
import { DISTRICTS, EMD_BY_DISTRICT, districtOf } from '@/shared/constants/region';
import { BIZ_TYPE } from '@/shared/constants/tag';
import { RestaurantApi } from '../api/restaurant.api';
import { buildAvoidTags, unmappedDiseases, sortKnownAvoidTagsFirst } from '../lib/avoidTags';
import { getCurrentPosition } from '@/core/utils/geo';
import { sponsorFor } from '@/core/lib/sponsor';
import { HEALTH_INPUT_ENABLED, SPONSOR_SLOT_LIST } from '@/core/config/env';
import SponsorSlot from '@/shared/ui/SponsorSlot';
import ShopSlot from '@/shared/ui/ShopSlot';
import LegalModal from '@/shared/ui/LegalModal';
import { PRIVACY_DOC } from '@/shared/legal/termsContent';
import { DATA_SOURCES_DOC } from '@/shared/legal/dataSources';
import { openDriveNavigation } from '@/core/utils/openLink';
import { PAGE_SIZE } from '../constants';
import { TILE_URL, TILE_ATTRIBUTION } from '@/shared/constants/map';
import { storeIcon, clusterIcon, userIcon } from '../lib/map';
import { dishKind } from '@/shared/utils/dish';
import { pickToday } from '../lib/todayPick';
import { useFilterStore } from '../stores/filterStore';
import Icon from '@/shared/ui/Icon';
import './Home.css';
import LocalEntry from '@/domains/local/components/LocalEntry';
import ListSheet from '../components/ListSheet';
import RestaurantCard from '../components/RestaurantCard';
import RestaurantDetailModal from '../components/RestaurantDetailModal';

const JEJU_CENTER = [33.4996, 126.5312];
const NO_MARKERS = []; // 매번 새 배열을 만들면 지도 마커를 처음부터 다시 그린다
const PEEK = 172; // 접은 목록에서 보이는 높이: 제목 + 오늘의 인증 밥상
const PEEK_TITLE = 60;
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

// 창 크기를 바꾸거나 기기를 돌려도 지도가 빈 칸 없이 채워지게 하고, 가까이 보면 가게 이름표를 켠다
const NAMES_FROM_ZOOM = 14;
function MapBehavior() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    ro.observe(el);
    const onZoom = () => el.classList.toggle('names-on', map.getZoom() >= NAMES_FROM_ZOOM);
    map.on('zoomend', onZoom);
    onZoom();
    return () => { ro.disconnect(); map.off('zoomend', onZoom); };
  }, [map]);
  return null;
}

// 내 위치를 켜면 지도를 그 위치로 이동
function MapRecenter({ position }) {
  const map = useMap();
  useEffect(() => {
    if (!position) return;
    map.flyTo(position, Math.max(map.getZoom(), 14), { duration: 0.6 });
  }, [position, map]);
  return null;
}

/*
 * 식당 마커 — leaflet.markercluster로 묶어서 표시 (공개 식당 650여 곳)
 * - 같은 좌표의 식당은 최대 확대 시 거미줄처럼 펼쳐져 하나씩 누를 수 있음
 * - 마커를 누르면 바로 onOpen(id) (상세 모달 /r/:id)
 * - fit: 마커가 바뀌면 전체가 보이도록 지도 범위를 맞춤
 */
function RestaurantClusters({ markers, onOpen, fit, wide, bottom }) {
  const map = useMap();
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  useEffect(() => {
    const group = L.markerClusterGroup({
      showCoverageOnHover: false,
      spiderfyOnMaxZoom: true,
      maxClusterRadius: 80, // 그림 마커와 이름표가 서로 겹치지 않는 간격
      iconCreateFunction: clusterIcon,
    });
    const valid = markers.filter(m => m.lat && m.lng);
    valid.forEach(m => {
      // 마커를 누르면 팝업 없이 바로 가게 상세가 열린다 (키보드 Enter도 같은 click)
      group.addLayer(
        L.marker([m.lat, m.lng], { icon: storeIcon(m), dishKind: dishKind(m), title: m.store_name, keyboard: true })
          .on('click', () => onOpenRef.current(m.id)),
      );
    });
    map.addLayer(group);
    if (fit && valid.length) {
      // animate: false — 확대 애니메이션 중 지도가 사라지면 _leaflet_pos 오류가 남
      // 휴대폰은 위쪽 검색·필터와 아래쪽 목록(bottom)만큼 비워서 맞춘다
      const short = map.getSize().y < 360; // 가로로 든 휴대폰: 검색·필터가 한 줄
      const padding = short
        ? { paddingTopLeft: [70, 80], paddingBottomRight: [40, bottom + 24] }
        : wide
        ? { paddingTopLeft: [60, 60], paddingBottomRight: [60, 60] }
        : { paddingTopLeft: [32, 140], paddingBottomRight: [32, bottom + 24] };
      map.fitBounds(group.getBounds(), { ...padding, maxZoom: 15, animate: false });
    }
    return () => { map.removeLayer(group); };
  }, [markers, fit, wide, bottom, map]);

  return null;
}

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { storeId } = useParams();
  const toast = useToast();

  // [Zustand] 필터 상태 — 컴포넌트 내부에서 호출
  const { search, district, emd, bizType, viewMode, setSearch, setDistrict, setEmd, setBizType, setViewMode, reset } = useFilterStore();
  const debounced = useDebounce(search, 500);

  // 넓은 화면(PC·가로 태블릿)은 목록과 지도를 나란히, 좁은 화면은 지도 위로 목록을 끌어올린다
  const wide = useMediaQuery(WIDE_SCREEN);
  const short = useMediaQuery(SHORT_SCREEN);
  const listOpen = viewMode === 'list';
  const listScrollRef = useRef(null);
  const feedRef = useRef(null);
  const { mapPicks, clearMapPicks } = useChatStore();

  // [useState] 필터 외 UI 상태
  const [userLoc, setUserLoc] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const sentinelRef = useRef(null);
  const [openDoc, setOpenDoc] = useState(null); // 처리방침이나 자료 출처 창

  const filters = useMemo(() => ({
    district: district !== '전체 지역' ? district : null,
    emd: district !== '전체 지역' && emd !== '전체 동네' ? emd : null,
    bizType: bizType !== '전체' ? bizType : null,
    avoidTags: buildAvoidTags(user?.healthProfile),
    keyword: debounced.trim() || null,
  }), [district, emd, bizType, debounced, user?.healthProfile]);

  /*
   * [TanStack Query] 식당 목록 — 무한 스크롤
   * - queryKey에 filters/userLoc 포함 → 필터 변경 시 자동 리페치
   * - getNextPageParam: userLoc 모드(근처)는 페이지네이션 없음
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
  } = useInfiniteQuery({
    queryKey: ['restaurants', filters, userLoc],
    queryFn: ({ pageParam = 0 }) =>
      userLoc
        ? RestaurantApi.listNearby({ lat: userLoc[0], lng: userLoc[1], filters })
        : RestaurantApi.listByFilter({ filters, page: pageParam }),
    getNextPageParam: (lastPage, allPages) => {
      if (userLoc) return undefined;
      return lastPage.length === PAGE_SIZE ? allPages.length : undefined;
    },
  });

  const rawRestaurants = useMemo(() => data?.pages.flat() ?? [], [data]);
  // 건강 필터 적용 시 정보 확인된 식당 먼저, 정보 없는 식당은 뒤로 (제외하지 않음)
  const restaurants = useMemo(
    () => (filters.avoidTags ? sortKnownAvoidTagsFirst(rawRestaurants) : rawRestaurants),
    [rawRestaurants, filters.avoidTags],
  );
  const unmapped = unmappedDiseases(user?.healthProfile);
  // 첫 쪽에서만 고른다. 받은 목록 전체에서 고르면 스크롤할 때마다 추천이 바뀐다
  const firstPage = data?.pages[0];
  const today = useMemo(() => pickToday(firstPage ?? []), [firstPage]);

  /*
   * [TanStack Query] 지도 마커 — 별도 쿼리
   * - filters만 의존 (userLoc 무관)
   * - 식당 목록과 독립적으로 캐싱
   */
  const {
    data: markers = NO_MARKERS,
    isSuccess: markersReady,
    isError: markersFailed,
    refetch: refetchMarkers,
  } = useQuery({
    queryKey: ['markers', filters],
    queryFn: () => RestaurantApi.listMarkers({ filters }),
  });

  // 오늘 쉬는 가게. 못 불러와도 목록은 그대로 쓴다
  const { data: offToday } = useQuery({ queryKey: ['store-board', 'today'], queryFn: RestaurantApi.listOffToday });

  // 검색이나 필터를 바꾸면 AI 추천 표시를 풀어 새 조건의 식당이 지도에 보이게 한다
  const lastFilters = useRef(filters);
  useEffect(() => {
    if (lastFilters.current === filters) return;
    lastFilters.current = filters;
    clearMapPicks();
  }, [filters, clearMapPicks]);

  // 내려 본 채로 검색이나 필터를 바꾸면 새 결과의 맨 위부터 보여 준다 (휴대폰은 펼친 목록, 넓은 화면은 페이지가 스크롤된다)
  useEffect(() => {
    if (listScrollRef.current) listScrollRef.current.scrollTop = 0;
    else if (feedRef.current?.getBoundingClientRect().top < 0) feedRef.current.scrollIntoView();
  }, [filters, userLoc]);

  // 에러 토스트
  useEffect(() => {
    if (isError) toast.error(error?.message || '식당을 불러오지 못했습니다.');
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
    initialData: () => restaurants.find(r => String(r.id) === storeId),
  });
  const detailMissing = Boolean(storeId) && (!validStoreId || detail === null);
  useEffect(() => {
    if (!detailMissing && !(storeId && detailFailed)) return;
    toast.error(detailMissing ? '식당을 찾을 수 없습니다.' : '식당을 불러오지 못했습니다.');
    navigate('/', { replace: true });
  }, [detailMissing, detailFailed, storeId, navigate, toast]);

  /*
   * [TanStack Query] IntersectionObserver → fetchNextPage
   * - hasNextPage / isFetchingNextPage 자동 관리
   * - userLoc 모드에서는 무한 스크롤 비활성
   */
  useEffect(() => {
    if (!sentinelRef.current || !hasNextPage || isFetchingNextPage || isLoading || userLoc) return;
    const obs = new IntersectionObserver(
      entries => { if (entries[0].isIntersecting) fetchNextPage(); },
      { root: wide ? null : listScrollRef.current, rootMargin: '200px' }
    );
    obs.observe(sentinelRef.current);
    return () => obs.disconnect();
  }, [hasNextPage, isFetchingNextPage, isLoading, fetchNextPage, userLoc, wide]);

  // 내 위치 켜기/끄기 — 켜면 가까운 순, 끄면 원래 필터 목록으로
  const [locating, setLocating] = useState(false);
  const toggleLocation = async () => {
    if (userLoc) {
      setUserLoc(null);
      toast.success('내 위치를 껐어요. 전체 목록을 보여드려요.');
      return;
    }
    setLocating(true);
    try {
      const loc = await getCurrentPosition();
      setUserLoc(loc);
      toast.success('내 위치 기준으로 가까운 식당을 보여드려요.');
    } catch (e) { toast.error(e.message); }
    finally { setLocating(false); }
  };

  /*
   * 상세 창은 방문 기록에 한 칸씩 쌓아, 휴대폰 뒤로가기로 창만 닫히게 한다.
   * fromApp: 앱 안에서 연 창 → 닫을 때 한 칸 뒤로. 링크로 바로 들어온 창은 홈 주소로 바꾼다.
   */
  const fromApp = Boolean(location.state?.fromApp);
  // chat: AI 대화도 한 칸으로 쌓는다. 대화에서 연 상세를 닫으면 대화로 돌아온다
  const chatOff = useAppState().off.chat; // 관리자가 채팅을 꺼 두면 안내 글이 들어 있다
  const chatOpen = CHAT_ENABLED && chatOff === undefined && Boolean(user) && Boolean(location.state?.chat);
  const openChat = () => { if (!chatOpen) navigate('/', { state: { chat: true, fromApp: true } }); };
  // 가입해야 쓰는 기능(MEMBER_FEATURES)을 눌렀을 때
  const join = (feature) => navigate('/login', { state: { feature } });
  const openDetail = (id) => {
    // 빠르게 두 번 누르면 같은 상세가 두 칸 쌓여 뒤로가기를 두 번 해야 한다
    if (window.location.pathname === `/r/${id}`) return;
    navigate(`/r/${id}`, { state: { fromApp: true, chat: chatOpen } });
  };
  const closeSheet = () => (fromApp ? navigate(-1) : navigate('/', { replace: true }));
  // 가게 위치만 카카오맵에 넘긴다. 경로는 카카오맵이 계산하고, 내 위치는 보내지 않는다
  const openDirections = (r) => {
    recordAction('directions');
    openDriveNavigation({ name: r.store_name, lat: r.lat, lng: r.lng });
  };

  // 목록 제목의 식당 수: 내 위치가 꺼져 있으면 지도 마커 수(전체), 켜져 있으면 근처 목록 수
  const countReady = userLoc ? !isLoading && !isError : markersReady;
  const totalCount = (userLoc ? restaurants.length : markers.length).toLocaleString('ko-KR');

  // 검색·지역·업종 — 휴대폰에서는 지도 위에 떠 있고, 넓은 화면에서는 목록 위에 놓인다
  const controls = (
    <div className="home-controls">
      <div className="search">
        <Icon name="search" size={22} className="search-ico" />
        <input value={search} onChange={e => setSearch(e.target.value)} enterKeyHint="search" maxLength={50} placeholder="식당, 메뉴 검색" aria-label="식당 검색" />
        {search && <button className="search-clear" onClick={() => setSearch('')} aria-label="지우기"><Icon name="close" size={14} strokeWidth={2.6} /></button>}
      </div>

      <div className="scroll-x filterbar">
        <button
          type="button"
          className={`locate ${userLoc ? 'on' : ''}`}
          onClick={toggleLocation}
          disabled={locating}
          aria-pressed={Boolean(userLoc)}
          aria-label={userLoc ? '내 위치 끄기' : '내 위치 켜기'}
        >
          <Icon name="locate" size={18} />
          <span className="locate-label">{locating ? '찾는 중' : userLoc ? '내 위치 켬' : '내 위치'}</span>
        </button>
        <select value={district} onChange={e => setDistrict(e.target.value)} aria-label="지역">
          {DISTRICTS.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        {district !== '전체 지역' && (
          <select value={emd} onChange={e => setEmd(e.target.value)} aria-label="동네">
            {EMD_BY_DISTRICT[district]?.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
        )}
        <nav className="chips-row" aria-label="업종">
          {BIZ_TYPE.map(t => (
            <button key={t} className={`chip ${bizType === t ? 'on' : ''}`} aria-pressed={bizType === t} onClick={() => setBizType(t)}>{t}</button>
          ))}
        </nav>
      </div>
    </div>
  );

  const diseases = user?.healthProfile?.diseases ?? [];
  const sponsor = sponsorFor(user); // 'google' | 'shop' | null
  const sponsorSlot = (i) => {
    const nth = sponsorAfter(i);
    if (!sponsor || nth < 0 || i + 1 >= restaurants.length) return null;
    return sponsor === 'shop' ? <ShopSlot from={nth} /> : <SponsorSlot slot={SPONSOR_SLOT_LIST} />;
  };
  const guide = (
    <section className="guide">
      <h2 className="guide-title">
        {diseases.length > 0
          ? <>{user?.name}님께 맞는 <br />밥상을 골라 보세요</>
          : <>오늘은 어떤 <br />밥상이 좋으세요?</>}
      </h2>
      {diseases.length > 0 && (
        <div className="guide-tags">
          <span className="guide-tags-label">나의 건강 필터</span>
          {diseases.map(d => <span key={d} className="guide-tag">{d}</span>)}
        </div>
      )}
      <p className="guide-note">
        {sponsor && <button type="button" className="guide-policy" onClick={() => setOpenDoc(PRIVACY_DOC)}>개인정보 처리방침</button>}
        {diseases.length > 0
          ? '피할 음식으로 확인된 식당은 빼고 보여드려요. 정보가 없는 식당은 거르지 못하니 가게에 확인해 주세요.'
          : '정부·지자체가 지정한 식당을 보여드려요. 나트륨 수치는 추정값이에요.'}
        {unmapped.length > 0 && ` ${unmapped.join('·')}은(는) 아직 기준이 없어 필터에 반영되지 않아요.`}
      </p>
      {HEALTH_INPUT_ENABLED && !user && (
        <button type="button" className="guide-join" onClick={() => join('health')}>
          <Icon name="heart" size={18} />내 건강에 맞게 보기<Icon name="chevron-right" size={18} />
        </button>
      )}
    </section>
  );
  const feed = (
    <>
      <div className="feed" ref={feedRef}>
        {wide && <div className="feed-head">
          <h2>{userLoc ? '내 주변 식당' : filters.avoidTags ? '건강 필터 식당' : '인증 식당'}</h2>
          {/* 총 개수: 근처 모드는 3km 안 전체를 한 번에 받고, 그 외에는 지도 마커 쿼리가 필터에 맞는 전체 목록이다 */}
          {!isLoading && (userLoc || markersReady) && (
            <span>{userLoc ? `내 주변 3km · 총 ${restaurants.length}곳` : `총 ${markers.length.toLocaleString('ko-KR')}곳`}</span>
          )}
        </div>}

        {isLoading ? (
          <>{[0, 1, 2].map(i => <SkeletonCard key={i} />)}</>
        ) : isError && restaurants.length === 0 ? (
          <EmptyState title="식당을 불러오지 못했어요" description="인터넷 연결을 확인한 뒤 다시 시도해 주세요."
            actionLabel="다시 시도" onAction={() => refetch()} />
        ) : restaurants.length === 0 ? (
          userLoc
            ? <EmptyState title="내 주변 3km 안에 맞는 식당이 없어요" description="내 위치를 끄면 전체 식당을 볼 수 있어요."
              actionLabel="내 위치 끄기" onAction={toggleLocation} />
            : filters.keyword
            ? <EmptyState title={`'${filters.keyword}' 검색 결과가 없어요`} description="다른 키워드로 검색해 보세요." />
            : <EmptyState title="조건에 맞는 식당이 없어요" description="동네를 바꾸거나 건강 필터를 확인해 보세요."
              actionLabel="전체 지역으로" onAction={() => reset()} />
        ) : (
          restaurants.map((r, i) => (
            <Fragment key={r.id}>
              <RestaurantCard restaurant={r} off={offToday?.[r.id]} index={i}
                showDistance={Boolean(userLoc)} healthFilterActive={Boolean(filters.avoidTags)}
                onOpen={openDetail} onDirections={openDirections} />
              {sponsorSlot(i)}
              {!filters.keyword && i + 1 === Math.min(LOCAL_AFTER, restaurants.length) && <LocalEntry />}
            </Fragment>
          ))
        )}

        {isFetchingNextPage && <SkeletonCard />}
        {hasNextPage && !isLoading && <div ref={sentinelRef} style={{ height: 10 }} />}
        {!hasNextPage && restaurants.length > 0 && <p className="feed-end">마지막 식당이에요</p>}
      </div>

      <p className="disclaimer">
        본 서비스는 공공데이터 기반 필터링 정보이며, 의학적 진단·처방을 대신할 수 없습니다. 취식 전 담당 의사와 상의하십시오.
        <button type="button" onClick={() => setOpenDoc(DATA_SOURCES_DOC)}>식당 정보 출처</button>
        <button type="button" onClick={() => navigate('/help')}>신고 · 문의</button>
      </p>
      {!user && (
        <button type="button" className="owner-join" onClick={() => join('owner')}>
          사장님이신가요?<b>가게 등록하기</b>
        </button>
      )}
    </>
  );

  const showToday = !short && Boolean(today) && markers.length > 0;
  const peek = showToday ? PEEK : PEEK_TITLE;
  const listTitle = `${userLoc ? '내 주변 식당' : filters.avoidTags ? '건강 필터 식당' : '인증 식당'}${countReady ? ` ${totalCount}곳` : ''}`;
  const todayCard = showToday && (
    <button type="button" className="today" onClick={() => openDetail(today.id)}>
      <span className="today-dish"><Dish store={today} /></span>
      <span className="today-text">
        <em>오늘의 인증 밥상</em>
        <strong>{today.store_name}</strong>
        <small>{[today.main_menu, today.emd && `${districtOf(today)} ${today.emd}`.trim()].filter(Boolean).join(' · ')}</small>
      </span>
      <Icon name="chevron-right" size={22} />
    </button>
  );

  return (
    <MobileFrame as="main" wide>
      <div className={`home ${wide ? 'home--split' : 'home--map'} ${CHAT_ENABLED ? 'home--chat' : ''} ${mapPicks ? 'home--picks' : ''}`} style={wide ? undefined : { '--peek-h': `${peek}px` }}>
        <header className={`home-header ${scrolled ? 'scrolled' : ''}`}>
          <div className="brand">
            <BrandMark size={38} />
            <div><h1>바른인증식당</h1><em>어디서 드시든, 안심되는 밥상</em></div>
          </div>
          {user
            ? <button className="home-mypage" onClick={() => navigate('/mypage')}><Icon name="user" size={18} />마이페이지</button>
            : <button className="home-mypage" onClick={() => join()}><Icon name="user" size={18} />로그인</button>}
        </header>
        <NoticeBar />

        {/* ── 넓은 화면의 목록 ── */}
        {wide && (
          <div className="home-list">
            {guide}
            {controls}
            {feed}
          </div>
        )}

        {/* ── 지도 ── 마커를 누르면 바로 가게 상세가 열림 */}
        <div className="map-stage">
          {!wide && controls}
          <MapContainer center={userLoc ?? JEJU_CENTER} zoom={12} style={{ width: '100%', height: '100%' }}>
            <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
            <MapBehavior />
            <MapRecenter position={userLoc} />
            {userLoc && <Marker position={userLoc} icon={userIcon} title="내 위치" keyboard={false} interactive={false} />}
            <RestaurantClusters markers={mapPicks ?? markers} onOpen={openDetail} fit={!userLoc || Boolean(mapPicks)} wide={wide} bottom={(short ? PEEK_TITLE : PEEK) + (mapPicks ? 60 : 0)} />
          </MapContainer>
          {markersFailed ? (
            <div className="map-notice" role="alert">
              <p>식당 위치를 불러오지 못했어요.</p>
              <Button size="sm" onClick={() => refetchMarkers()}>다시 시도</Button>
            </div>
          ) : markersReady && markers.length === 0 && !mapPicks && (
            <div className="map-notice" role="status">
              <p>{filters.keyword ? `'${filters.keyword}' 검색 결과가 없어요.` : '조건에 맞는 식당이 없어요.'}</p>
              <Button size="sm" variant="ghost" onClick={() => reset()}>전체 식당 보기</Button>
            </div>
          )}
          {/* AI가 추천한 식당만 지도에 남아 있을 때, 전체로 돌아가는 길을 늘 보여 준다 */}
          {mapPicks && (
            <button type="button" className="picks-pill" onClick={clearMapPicks}>
              AI 추천 {mapPicks.length}곳만 표시 중<b>전체 보기</b>
            </button>
          )}
          {!wide && (
            <ListSheet open={listOpen} onChange={(open) => setViewMode(open ? 'list' : 'map')}
              peek={peek} title={listTitle} preview={todayCard} scrollRef={listScrollRef}>
              {guide}
              {feed}
            </ListSheet>
          )}
        </div>

        {/* ── AI 채팅 ── */}
        {chatOpen && <ChatPanel avoidTags={filters.avoidTags} diseases={diseases} onOpenStore={openDetail} onClose={closeSheet} />}
        {CHAT_ENABLED && (chatOff !== undefined ? <ChatDockOff message={chatOff} /> : user ? <ChatDock onOpen={openChat} /> : <ChatDockLocked onJoin={() => join('chat')} />)}
      </div>

      {openDoc && <LegalModal doc={openDoc} onClose={() => setOpenDoc(null)} />}

      {detail && validStoreId && (
        <RestaurantDetailModal
          key={detail.id}
          restaurant={detail}
          avoidTags={filters.avoidTags}
          diseases={diseases}
          sponsor={sponsor}
          onClose={closeSheet}
          onDirections={openDirections}
          onJoin={() => navigate('/login', { state: { feature: 'save', storeId: detail.id } })}
        />
      )}
    </MobileFrame>
  );
}