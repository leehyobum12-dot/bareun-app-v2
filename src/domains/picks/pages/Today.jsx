// 오늘 여기 어때요 (/today): 인증 식당 3곳을 골라 주고, 그대로 친구에게 보내 투표한다
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { SkeletonCard } from '@/shared/ui/Skeleton'
import { useToast } from '@/shared/ui/ToastProvider'
import { useAuth } from '@/domains/auth'
import { useAppState } from '@/shared/hooks/useAppState'
import { useStamps } from '@/domains/stamps/hooks/useStamps'
import { getCurrentPosition, distanceMeters } from '@/core/utils/geo'
import { RestaurantApi } from '@/domains/restaurant/api/restaurant.api'
import { buildAvoidTags } from '@/domains/restaurant/lib/avoidTags'
import { NO_FILTERS } from '@/domains/restaurant/lib/storeQueries'
import { districtOf } from '@/shared/constants/region'
import PickFrame from '../components/PickFrame'
import PickStore from '../components/PickStore'
import { PicksApi } from '../api/picks.api'
import { ballotPath, myBallots, voterOf } from '../lib/ballot'
import { DRAW_SIZE, isDrawable } from '../lib/draw'
import { AREAS, useDrawStore } from '../stores/drawStore'
import { placeName, storeName, tr } from '@/core/i18n'

const [ALL, NEAR] = AREAS
const SAVED = AREAS.at(-1)
const NEAR_METERS = 3000
const away = (spot, s) => (spot && s.lat && s.lng ? distanceMeters(spot, [s.lat, s.lng]) : null)

export default function Today() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const off = useAppState().off.group_pick
  const { area, spot, list, stale, round, setArea, redraw, toggleKeep, remove } = useDrawStore()
  const { data: stamps } = useStamps()
  const savedIds = useMemo(() => new Set(stamps?.saved.filter((s) => s.shown).map((s) => s.id)), [stamps])

  // 전체를 받아 이 기기에서 고른다. 고른 지역이나 위치는 요청에 넣지 않는다 (restaurant.api.js의 listAllCards)
  const filters = useMemo(() => ({ ...NO_FILTERS, avoidTags: buildAvoidTags(user?.healthProfile) }), [user?.healthProfile])
  const { data: cards, isError, refetch } = useQuery({ queryKey: ['restaurants', 'cards', filters], queryFn: () => RestaurantApi.listAllCards({ filters }) })
  const { data: offToday, isPending: offPending } = useQuery({ queryKey: ['store-board', 'today'], queryFn: RestaurantApi.listOffToday })

  const pool = useMemo(() => cards?.filter((s) => {
    if (area === SAVED) return savedIds.has(s.id) && !['closed', 'sold_out'].includes(offToday?.[s.id]) // 직접 저장한 곳은 기준으로 거르지 않는다
    if (!isDrawable(s, offToday?.[s.id])) return false
    if (area === NEAR) return (away(spot, s) ?? Infinity) <= NEAR_METERS
    return area === ALL || districtOf(s) === area
  }), [cards, offToday, area, spot, savedIds])

  // 처음 열거나 지역을 바꾸면 바로 뽑아 보여 준다. 직접 담은 식당이 있으면 그대로 둔다
  const ready = Boolean(pool) && !offPending
  useEffect(() => {
    if (ready && stale) redraw(pool)
  }, [ready, stale, pool, redraw])

  const [locating, setLocating] = useState(false)
  const choose = async (next) => {
    if (next !== NEAR) { setArea(next); return }
    setLocating(true)
    try { setArea(NEAR, await getCurrentPosition()) } catch (e) { toast.error(e.message) }
    finally { setLocating(false) }
  }

  const start = useMutation({
    networkMode: 'always',
    mutationFn: () => PicksApi.start(list.length),
    onSuccess: (id) => {
      const ids = list.map((p) => p.store.id)
      voterOf(id, ids) // 만든 투표를 이 기기에서 다시 찾을 수 있게 적어 둔다
      navigate(ballotPath(id, ids), { state: { made: true } })
    },
    onError: (e) => toast.error(e.message),
  })

  const areas = AREAS.filter((a) => a !== SAVED || savedIds.size > 1)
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
        {areas.map((a) => (
          <button key={a} type="button" className={`chip ${area === a ? 'on' : ''}`} aria-pressed={area === a} disabled={locating} onClick={() => choose(a)}>
            {a === NEAR && <Icon name="locate" size={18} />}
            {a === NEAR && locating ? tr('찾는 중') : [ALL, NEAR, SAVED].includes(a) ? tr(a) : placeName(a)}
          </button>
        ))}
      </div>

      {isError && !cards ? (
        <EmptyState title={tr('식당을 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
      ) : !list ? (
        <div className="pk-list">{[0, 1, 2].map((i) => <SkeletonCard key={i} />)}</div>
      ) : !list.length ? (
        pool?.length === 0
          ? <EmptyState title={area === NEAR ? tr('내 주변 3km 안에 고를 식당이 없어요') : tr('고를 식당이 없어요')} description={tr('다른 지역을 골라 보세요.')} actionLabel={area === ALL ? undefined : tr('전체에서 고르기')} onAction={() => choose(ALL)} />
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
              <li key={b.id}><Link to={ballotPath(b.id, b.stores)}><Icon name="list-checks" size={20} /><span>{b.stores.map((id) => cards?.find((s) => s.id === id)).filter(Boolean).map((s) => storeName(s.store_name)).join(', ') || tr('식당 {count}곳', { count: b.stores.length })}</span><Icon name="chevron-right" size={18} /></Link></li>
            ))}
          </ul>
        </section>
      )}
      {area === NEAR && <p className="pk-hint">{tr('위치는 이 기기에서 거리를 재는 데만 쓰고 보내거나 저장하지 않아요.')}</p>}
      {area !== SAVED && <p className="pk-hint">{tr('공공 지정이 확인된 식당에서 무작위로 골라요. 광고나 순위가 아니에요.')}</p>}
    </PickFrame>
  )
}
