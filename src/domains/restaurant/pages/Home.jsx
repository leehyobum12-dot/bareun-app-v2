// domains/restaurant/pages/Home.jsx
import { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import MobileFrame from '@/shared/ui/MobileFrame'
import SodiumBadge from '@/shared/ui/SodiumBadge'
import CertBadge from '@/shared/ui/CertBadge'
import EmptyState from '@/shared/ui/EmptyState'
import { SkeletonCard } from '@/shared/ui/Skeleton'
import Button from '@/shared/ui/Button'
import { useToast } from '@/app/providers/ToastProvider'
import { useAuth } from '@/domains/auth'
import { DISTRICTS } from '@/shared/constants/region'
import { parseCerts } from '@/shared/lib/certs'
import { BIZ_TYPE } from '@/shared/constants/tag'
import { DISEASE_CATEGORIES } from '@/domains/onboarding/constants'
import { SIDO_SHORT } from '@/core/utils/address'
import { isSafeUrl } from '@/core/security/validators'
import { openExternalLink } from '@/core/utils/openLink'
import { useFilterStore } from '../stores/filterStore'
import { useRestaurantFeed } from '../hooks/useRestaurantFeed'
import { useMapMarkers } from '../hooks/useMapMarkers'
import { useLocationPermission } from '../hooks/useLocationPermission'
import { useRestaurantDeepLink } from '../hooks/useRestaurantDeepLink'
import { useRegionOptions } from '../hooks/useRegionOptions'
import { sidoSelectOptions } from '../lib/regionTree'
import DirectionsModal from '../components/DirectionsModal'
import RestaurantDetailModal from '../components/RestaurantDetailModal'
import MapExpandModal from '../components/MapExpandModal'   // ✅ 신규
import { Recenter, hasCoords } from '../components/MapHelpers'
import './Home.css'

delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
})

export default function Home() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { storeId } = useParams()
  const toast = useToast()
  const sentinelRef = useRef(null)

  const { search, district, sigungu, emd, bizType, radius,
    setSearch, setDistrict, setSigungu, setEmd, setBizType, setRadius, reset } = useFilterStore()

  const { userLoc, nearbyMode, busy, toggleNearby } = useLocationPermission()
  const activeLoc = nearbyMode ? userLoc : null   // 피드는 모드에 따라서만 사용

  const { restaurants, filters, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isError, error } =
    useRestaurantFeed(user, activeLoc, radius)
  const markers = useMapMarkers(filters)
  const { detailTarget } = useRestaurantDeepLink(storeId, restaurants)

  // 지역 드롭다운: DB 실데이터 기준 (데이터 없는 시도는 숨김)
  const regionTree = useRegionOptions()
  const sidoOptions = sidoSelectOptions(DISTRICTS, regionTree.sidos, district)
  const sigunguOptions = regionTree.sigunguBySi[district] ?? []
  const emdOptions = regionTree.emdBySigungu[`${district}|${sigungu}`] ?? []

  const [scrolled, setScrolled] = useState(false)
  const [compact, setCompact] = useState(false)     // ✅ 스크롤 시 지도 축소
  const [mapOpen, setMapOpen] = useState(false)     // ✅ 전체화면 지도
  const [directionsTarget, setDirectionsTarget] = useState(null)

  // 스크롤 감지: 헤더 그림자 + 스티키 컴팩트 모드
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8)
      setCompact(window.scrollY > 220)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (isError) toast.error(error?.message || '식당을 불러오지 못했습니다.')
  }, [isError, error, toast])

  useEffect(() => {
    if (!sentinelRef.current || !hasNextPage || isFetchingNextPage || isLoading || activeLoc) return
    const obs = new IntersectionObserver(
      entries => { if (entries[0].isIntersecting) fetchNextPage() },
      { rootMargin: '200px' }
    )
    obs.observe(sentinelRef.current)
    return () => obs.disconnect()
  }, [hasNextPage, isFetchingNextPage, isLoading, fetchNextPage, activeLoc])

  const diseases = user?.healthProfile?.diseases ?? []

  return (
    <MobileFrame>
      <div className="home">
        {/* ── 헤더 (sticky top) ── */}
        <header className={`home-header ${scrolled ? 'scrolled' : ''}`}>
          <div className="home-header-inner">
            <div className="brand">
              <span className="brand-mark">🏮</span>
              <div><strong>바른인증식당</strong><em>건강한 외식을 위한 추천</em></div>
            </div>
            <button className="home-mypage" onClick={() => navigate('/mypage')}>마이페이지</button>
          </div>
        </header>

        {/* ── 컴팩트 가이드 (스크롤 시 사라짐) ── */}
        <section className="guide-compact reveal">
          <div className="guide-compact-text">
            <strong>
              {diseases.length > 0 ? `${diseases.join('·')} 관리 중 · ${user?.name}님을 위한 식탁` : `오늘은 ${user?.name}님을 위한 순한 한 끼`}
            </strong>
            <span>나트륨 800mg↓ 우선</span>
          </div>
          {diseases.length > 0 && (
            <div className="guide-tags">
              {diseases.map(d => <span key={d} className="guide-tag">{d}</span>)}
            </div>
          )}
          <p className="disclaimer">
          ⚠️ 본 서비스는 공공데이터 기반 필터링 정보이며, 의학적 진단·처방을 대신할 수 없습니다.
        </p>
        </section>

        {/* ── 스티키 상단 스택: 필터 + 카테고리 + 지도 ── */}
        <div className={`home-sticky ${compact ? 'is-compact' : ''}`}>
          <div className="filterbar">
            <button className={`locate-pill ${nearbyMode ? 'on' : ''}`} onClick={toggleNearby}
              disabled={busy} aria-pressed={nearbyMode}>
              <span aria-hidden>⌖</span>{busy ? '확인 중' : nearbyMode ? '내 주변 ON' : '내 주변'}
            </button>

            <select value={district} disabled={nearbyMode} onChange={e => setDistrict(e.target.value)} aria-label="지역">
              {sidoOptions.map(d => (
                <option key={d} value={d}>{d === '전체 지역' ? d : (SIDO_SHORT[d] ?? d)}</option>
              ))}
            </select>

            {/* ✅ 2단계: 시군구 (시도 선택 후) */}
            {!nearbyMode && district !== '전체 지역' && sigunguOptions.length > 0 && (
              <select value={sigungu ?? ''} onChange={e => setSigungu(e.target.value || null)} aria-label="시군구">
                <option value="">전체 시군구</option>
                {sigunguOptions.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            )}

            {/* ✅ 3단계: 읍면동 (시군구 선택 후) */}
            {!nearbyMode && sigungu && emdOptions.length > 0 && (
              <select value={emd} onChange={e => setEmd(e.target.value)} aria-label="동네">
                <option value="전체 동네">전체 동네</option>
                {emdOptions.map(e => <option key={e} value={e}>{e}</option>)}
              </select>
            )}
          </div>

          {/* 반경 슬라이더 (내 위치 모드) */}
          {userLoc && (
            <div className="radius-row">
              <input type="range" min={1000} max={10000} step={500} value={radius}
                onChange={(e) => setRadius(Number(e.target.value))} aria-label="검색 반경" />
              <strong>{(radius / 1000).toFixed(1).replace('.0', '')}km</strong>
            </div>
          )}

          <nav className="scroll-x chips-row" aria-label="업종">
            {BIZ_TYPE.map(t => (
              <button key={t} className={`chip ${bizType === t ? 'on' : ''}`} onClick={() => setBizType(t)}>{t}</button>
            ))}
          </nav>

          {/* ✅ 컴팩트 지도 (드래그 비활성 → 페이지 스크롤 방해 없음) */}
          <div className="map-wrap">
            <MapContainer
              center={userLoc ?? [33.4996, 126.5312]}
              zoom={12}
              zoomControl={false}
              scrollWheelZoom={false}
              dragging={true}
              touchZoom={true}
              style={{ width: '100%', height: '100%' }}
            >
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              {/* center prop은 마운트 후 무시됨 → 내 주변 ON 시 내 위치로 직접 이동 */}
              {activeLoc && <Recenter center={activeLoc} zoom={14} />}
              {userLoc && <Marker position={userLoc}><Popup>내 위치</Popup></Marker>}
              {markers.filter(hasCoords).map(m => (
                <Marker key={m.id} position={[m.lat, m.lng]}><Popup closeButton={false}><strong>{m.store_name}</strong></Popup></Marker>
              ))}
            </MapContainer>
            <button className="map-expand" onClick={() => setMapOpen(true)}>⛶ 확대</button>
            <p className="map-hint">드래그로 이동 · ⛶ 터치 시 크게 보기</p>          </div>
        </div>

        {/* ── 무한스크롤 피드 ── */}
        <div className="feed">
          <div className="feed-head">
            <h2>필터링 안심 식당</h2>
            <span>{restaurants.length}곳</span>
          </div>

          {isLoading ? (
            <div className="feed-list">{[0, 1, 2].map(i => <SkeletonCard key={i} />)}</div>
          ) : restaurants.length === 0 ? (
            search
              ? <EmptyState icon="🔍" title={`'${search}' 검색 결과가 없어요`} description="다른 키워드로 검색해 보세요." />
              : <EmptyState icon="🍽️" title="조건에 맞는 식당이 없어요" description="동네를 바꾸거나 건강 필터를 확인해 보세요."
                actionLabel="전체 지역으로" onAction={() => reset()} />
          ) : (
            <div className="feed-list">
              {restaurants.map((r, i) => {
                const dist = r.distance_meters != null
                  ? (r.distance_meters < 1000 ? `${Math.round(r.distance_meters)}m` : `${(r.distance_meters / 1000).toFixed(1)}km`)
                  : (SIDO_SHORT[r.si] ?? r.si)
                return (
                  <article key={r.id} className="card card-hover r-card reveal" style={{ '--d': `${Math.min(i, 8) * 45}ms` }}>
                    <div className="r-card-badges r-card-badges-top">
                      <div className="r-card-badges-left">
                        <SodiumBadge sodium={r.est_sodium_mg} isMeasurable={r.is_measurable} />
                        {parseCerts(r.certs).map(c => <CertBadge key={c} cert={c} />)}
                      </div>
                      <span className="r-card-biz">{r.biz_type}</span>
                    </div>
                    <div className="r-card-top">
                      <div className="r-card-emoji">🍲</div>
                      <div className="r-card-body">
                        <div className="r-card-name-row">
                          <h3>{r.store_name}</h3>
                          <span className="r-card-dist">🚶 {dist}</span>
                        </div>
                        <p className="r-card-addr">📍 {r.region || `${r.si ?? ''} ${r.emd ?? ''}`.trim()}</p>
                        <p className="r-card-menu">{r.main_menu}</p>
                      </div>
                    </div>
                    <Button variant="ghost" block className="r-card-detail" onClick={() => navigate(`/r/${r.id}`)}>
                      가게 상세보기
                    </Button>
                    <div className="r-card-actions">
                      <Button variant="ghost" className="r-card-btn" disabled={!isSafeUrl(r.naver_url)}
                        onClick={() => isSafeUrl(r.naver_url) && openExternalLink(r.naver_url)}>
                        📅 예약
                      </Button>
                      <Button className="r-card-btn" disabled={!r.lat || !r.lng}
                        onClick={() => r.lat && r.lng && setDirectionsTarget(r)}>
                        🗺️ 길찾기
                      </Button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {isFetchingNextPage && <SkeletonCard />}
          {hasNextPage && !isLoading && <div ref={sentinelRef} style={{ height: 10 }} />}
          {!hasNextPage && restaurants.length > 0 && <p className="feed-end">마지막 식당입니다 🍽️</p>}
        </div>

        {/* ── ✅ 하단 고정 검색바 ── */}
        <div className="home-bottombar">
          <span className="search-ico" aria-hidden>🔍</span>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="맛집, 메뉴를 검색해보세요" aria-label="식당 검색" />
          {search && <button className="search-clear" onClick={() => setSearch('')} aria-label="지우기">✕</button>}
        </div>
      </div>

      {/* ✅ 전체화면 지도 */}
      {mapOpen && (
        <MapExpandModal
          center={userLoc ?? [33.4996, 126.5312]}
          userLoc={userLoc}
          markers={markers}
          onClose={() => setMapOpen(false)}
        />
      )}

      {directionsTarget && (
        <DirectionsModal restaurant={directionsTarget} userLoc={userLoc} onClose={() => setDirectionsTarget(null)} />
      )}
      {detailTarget && (
        <RestaurantDetailModal restaurant={detailTarget} onClose={() => navigate('/')}
          onDirections={(r) => { navigate('/'); setDirectionsTarget(r) }} />
      )}
    </MobileFrame>
  )
}