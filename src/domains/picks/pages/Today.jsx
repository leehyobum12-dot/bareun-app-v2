// 오늘 여기 어때요 (/today): 인증 식당 3곳을 골라 주고, 그대로 친구에게 보내 투표한다
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { SkeletonCard } from '@/shared/ui/Skeleton'
import { useToast } from '@/shared/ui/ToastProvider'
import { useAuth } from '@/domains/auth'
import { useAppState } from '@/shared/hooks/useAppState'
import { useStamps } from '@/domains/stamps/hooks/useStamps'
import { distanceMeters } from '@/core/utils/geo'
import { RestaurantApi } from '@/domains/restaurant/api/restaurant.api'
import { buildAvoidTags } from '@/domains/restaurant/lib/avoidTags'
import RegionPicker from '@/domains/restaurant/components/RegionPicker'
import { regionName } from '@/domains/restaurant/lib/regionName'
import { groupByProvince, regionsAround } from '@/domains/restaurant/lib/regions'
import { regionsQuery } from '@/domains/restaurant/lib/storeQueries'
import { useFilterStore } from '@/domains/restaurant/stores/filterStore'
import PickFrame from '../components/PickFrame'
import PickStore from '../components/PickStore'
import { PicksApi } from '../api/picks.api'
import { ballotPath, myBallots, regionCodes, voterOf } from '../lib/ballot'
import { DRAW_SIZE, isDrawable } from '../lib/draw'
import { poolQuery } from '../lib/pool'
import { useDrawStore } from '../stores/drawStore'
import { useDrawArea } from '../hooks/useDrawArea'
import { placeName, storeName, tr } from '@/core/i18n'

const NEAR_METERS = 3000
const FEW = 3 // 시·군·구가 이보다 많은 시·도는 고르는 창에서만 고른다
const NO_REGIONS = []
const away = (spot, s) => (spot && s.lat && s.lng ? distanceMeters(spot, [s.lat, s.lng]) : null)

export default function Today() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const off = useAppState().off.group_pick
  const location = useLocation()
  const { list, stale, round, redraw, toggleKeep, remove } = useDrawStore()
  const { area, setArea, goNear, locating, asking } = useDrawArea()
  const recent = useFilterStore((s) => s.recent)
  const spot = area?.kind === 'near' ? area.at : null
  const { data: stamps } = useStamps()
  const savedIds = useMemo(() => stamps?.saved.filter((s) => s.shown).map((s) => s.id) ?? [], [stamps])

  const avoidTags = useMemo(() => buildAvoidTags(user?.healthProfile), [user?.healthProfile])
  const { data: index = NO_REGIONS, isError: indexFailed, refetch: refetchIndex } = useQuery(regionsQuery)
  const nearIndex = area?.kind === 'near' ? index : NO_REGIONS
  const regions = useMemo(() => {
    if (area?.kind === 'region') return [{ province: area.province, sigungu: area.sigungu }]
    return area?.kind === 'near' && nearIndex.length ? regionsAround(nearIndex, area.at, NEAR_METERS) : undefined
  }, [area, nearIndex])
  const inRegions = useQuery(poolQuery(regions, avoidTags))
  // 저장한 식당은 서버도 이미 알고 있어 번호로 받는다
  const saved = useQuery({ queryKey: ['restaurants', 'saved', savedIds], queryFn: () => RestaurantApi.listByIds(savedIds), enabled: area?.kind === 'saved' })
  const { data: cards, isError: cardsFailed, refetch: refetchCards } = area?.kind === 'saved' ? saved : inRegions
  const isError = cardsFailed || (area?.kind === 'near' && indexFailed && !index.length)
  const refetch = () => (regions || area?.kind === 'saved' ? refetchCards() : refetchIndex())
  const { data: offToday, isPending: offPending } = useQuery({ queryKey: ['store-board', 'today'], queryFn: RestaurantApi.listOffToday })

  const pool = useMemo(() => cards?.filter((s) => {
    if (area.kind === 'saved') return !['closed', 'sold_out'].includes(offToday?.[s.id]) && !s.avoid_tags?.some((t) => avoidTags?.includes(t)) // 직접 저장한 곳은 인증 기준으로 거르지 않는다
    if (!isDrawable(s, offToday?.[s.id])) return false
    return !spot || (away(spot, s) ?? Infinity) <= NEAR_METERS
  }), [cards, offToday, area, spot, avoidTags])

  // 처음 열거나 지역을 바꾸면 바로 뽑아 보여 준다. 직접 담은 식당이 있으면 그대로 둔다
  const ready = Boolean(pool) && !offPending
  useEffect(() => {
    if (ready && stale) redraw(pool)
  }, [ready, stale, pool, redraw])

  // 고르는 창은 방문 기록에 한 칸 쌓아, 휴대폰 뒤로가기로 창만 닫히게 한다
  const picking = Boolean(location.state?.pick)
  const openPicker = () => navigate('/today', { state: { ...location.state, pick: true } })
  const closePicker = () => navigate(-1)

  const start = useMutation({
    networkMode: 'always',
    mutationFn: () => PicksApi.start(list.length),
    onSuccess: (id) => {
      const ids = list.map((p) => p.store.id)
      const codes = regionCodes(list.map((p) => p.store))
      voterOf(id, ids, codes) // 만든 투표를 이 기기에서 다시 찾을 수 있게 적어 둔다
      navigate(ballotPath(id, ids, codes), { state: { made: true } })
    },
    onError: (e) => toast.error(e.message),
  })

  const isRegion = area?.kind === 'region'
  const group = groupByProvince(index).find((g) => g.province === area?.province)
  // 제주처럼 나뉜 곳이 적으면 창을 열지 않고 바로 바꾼다
  const siblings = group && group.sigungu.length > 1 && group.sigungu.length <= FEW ? [null, ...group.sigungu.map((r) => r.sigungu)].filter((s) => s !== area.sigungu) : []
  const ballots = myBallots()
  const free = !list?.length || list.length < DRAW_SIZE || list.some((p) => !p.keep)
  const again = () => { if (!redraw(pool)) toast.success(tr('여기서 고를 수 있는 식당은 모두 보여드렸어요.')) }

  return (
    <PickFrame wide title={tr('오늘 여기 어때요')} foot={list && (
      <>
        <Button variant="soft" size="lg" disabled={!free || !pool?.length} onClick={again}>
          <Icon name="shuffle" size={20} />{list.length < DRAW_SIZE ? tr('더 뽑기') : tr('다시 뽑기')}
        </Button>
        {off === undefined && (
          <Button size="lg" disabled={list.length < 2 || start.isPending} onClick={() => start.mutate()}>
            <Icon name="users" size={20} />{tr('친구와 고르기')}
          </Button>
        )}
      </>
    )}>
      <p className="pk-lead">{tr('인증 식당 가운데 {DRAW_SIZE}곳을 골라 드려요. 마음에 드는 곳은 고정하고 다시 뽑아 보세요.', { DRAW_SIZE })}</p>
      <div className="scroll-x pk-areas" role="group" aria-label={tr('어디서 고를까요?')}>
        <button type="button" className={`chip ${isRegion ? 'on' : ''}`} aria-haspopup="dialog" onClick={openPicker}
          aria-label={isRegion ? tr('보는 지역: {place}. 바꾸기', { place: regionName(area) }) : undefined}>
          <Icon name="map-pin" size={18} />{isRegion ? regionName(area) : tr('지역 고르기')}<Icon name="chevron-right" size={16} className="pk-more" />
        </button>
        <button type="button" className={`chip ${spot ? 'on' : ''}`} aria-pressed={Boolean(spot)} disabled={locating} onClick={goNear}>
          <Icon name="locate" size={18} />{locating ? tr('찾는 중') : tr('내 주변')}
        </button>
        {siblings.map((sigungu) => (
          <button key={sigungu ?? ''} type="button" className="chip" disabled={locating} onClick={() => setArea({ kind: 'region', province: area.province, sigungu })}>
            {regionName({ province: area.province, sigungu })}
          </button>
        ))}
        {savedIds.length > 1 && (
          <button type="button" className={`chip ${area?.kind === 'saved' ? 'on' : ''}`} aria-pressed={area?.kind === 'saved'} disabled={locating} onClick={() => setArea({ kind: 'saved' })}>{tr('저장한 곳')}</button>
        )}
      </div>

      {isError && !cards ? (
        <EmptyState title={tr('식당을 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
      ) : asking && !list ? (
        <EmptyState title={tr('어디에서 고를까요?')} description={tr('지역을 고르면 그 안에서 3곳을 골라 드려요.')} actionLabel={tr('지역 고르기')} onAction={openPicker} />
      ) : !list ? (
        <div className="pk-list">{[0, 1, 2].map((i) => <SkeletonCard key={i} />)}</div>
      ) : !list.length ? (
        pool?.length === 0
          ? <EmptyState title={spot ? tr('내 주변 3km 안에 고를 식당이 없어요') : tr('고를 식당이 없어요')} description={tr('다른 지역을 골라 보세요.')} actionLabel={tr('지역 고르기')} onAction={openPicker} />
          : <EmptyState title={tr('고른 식당이 없어요')} description={tr('아래 단추를 누르면 새로 골라 드려요.')} />
      ) : (
        <ul className="pk-list" aria-live="polite">
          {list.map(({ store, keep }, i) => (
            <li key={`${store.id}-${keep ? 'keep' : round}`} className={`card pk-card ${keep ? 'on' : 'reveal'}`} style={{ '--d': `${i * 70}ms` }}>
              <Link to={`/r/${store.id}`} state={{ fromApp: true }} className="pk-open"><PickStore store={store} distance={away(spot, store)} /><Icon name="chevron-right" size={20} /></Link>
              <div className="pk-tools">
                <button type="button" aria-pressed={keep} aria-label={tr('{store_name} 고정', { store_name: storeName(store.store_name) })} onClick={() => toggleKeep(store.id)}><Icon name={keep ? 'check' : 'bookmark'} size={18} />{keep ? tr('고정함') : tr('고정')}</button>
                <button type="button" aria-label={tr('{store_name} 빼기', { store_name: storeName(store.store_name) })} onClick={() => remove(store.id)}><Icon name="close" size={18} />{tr('빼기')}</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {off !== undefined && <p className="pk-hint">{off || tr('지금은 같이 고르기를 쓸 수 없어요. 잠시 후 다시 시도해 주세요.')}</p>}
      {ballots.length > 0 && (
        <section className="pk-mine">
          <h2>{tr('최근 투표')}</h2>
          <ul>
            {ballots.slice(0, 3).map((b) => (
              <li key={b.id}><Link to={ballotPath(b.id, b.stores, b.codes)}><Icon name="list-checks" size={20} /><span>{b.stores.map((id) => cards?.find((s) => s.id === id)).filter(Boolean).map((s) => storeName(s.store_name)).join(', ') || tr('식당 {count}곳', { count: b.stores.length })}</span><Icon name="chevron-right" size={18} /></Link></li>
            ))}
          </ul>
        </section>
      )}
      {spot && <p className="pk-hint">{tr('위치는 이 기기에서 거리를 재는 데만 쓰고 저장하지 않아요. 서버는 어느 시·군·구의 식당을 받았는지만 알 수 있어요.')}</p>}
      {area?.kind !== 'saved' && <p className="pk-hint">{tr('공공 지정이 확인된 식당에서 무작위로 골라요. 광고나 순위가 아니에요.')}</p>}
      {picking && (
        <RegionPicker regions={index} failed={indexFailed && !index.length} onRetry={refetchIndex} scope={isRegion ? area : null} recent={recent} locating={locating}
          onNear={async () => { if (await goNear()) closePicker() }}
          onPick={({ province, sigungu }) => { setArea({ kind: 'region', province, sigungu: sigungu ?? null }); closePicker() }}
          onClose={closePicker} />
      )}
    </PickFrame>
  )
}
