// 저장한 식당 (/saved): 단골, 관심, 같이 고르기. 같이 고르기에서는 골라서 바로 투표를 만든다
import { useNavigate, useSearchParams } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import { ListWait } from '@/shared/ui/loading/Loading'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useAppState } from '@/shared/hooks/useAppState'
import { useStartPick } from '@/domains/picks/hooks/useStartPick'
import { MAX_PICKS } from '@/domains/picks/lib/draw'
import { useDrawStore } from '@/domains/picks/stores/drawStore'
import { RestaurantApi } from '@/domains/restaurant/api/restaurant.api'
import { useOffToday } from '@/domains/restaurant/hooks/useOffToday'
import { useEventStores } from '@/domains/restaurant/hooks/useStoreEvents'
import { districtOf } from '@/shared/constants/region'
import StoreRow from '../components/StoreRow'
import { useStamps } from '../hooks/useStamps'
import { KINDS, savedAs } from '../lib/kinds'
import '../components/stamps.css'
import { placeName, storeName, tr } from '@/core/i18n'

export default function Saved() {
  const navigate = useNavigate()
  const { data, isError, refetch, busy, keep } = useStamps()
  // 고른 칸을 주소에 두어 상세를 보고 돌아와도 그대로 있다
  const [params, setParams] = useSearchParams()
  const kind = KINDS.find((k) => k.key === params.get('tab')) ?? KINDS[0]
  const list = data ? savedAs(data, kind.key) : []
  const picking = kind.key === 'together' && list.length > 0

  const { data: offToday } = useOffToday()
  const events = useEventStores()
  const off = useAppState().off.group_pick
  const start = useStartPick()
  const { unpicked, setUnpicked } = useDrawStore()
  const open = list.filter((s) => s.shown)
  const chosen = picking ? open.filter((s) => !unpicked.includes(s.id)).slice(0, MAX_PICKS).map((s) => s.id) : []
  const toggle = (id) => {
    const next = chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id]
    setUnpicked(open.map((s) => s.id).filter((c) => !next.includes(c)))
  }
  const make = () => start.mutate(async () => {
    // 무엇을 골랐는지 서버가 모르게, 고른 곳만이 아니라 담은 곳을 모두 받아 여기서 추린다
    const stores = await RestaurantApi.listByIds(open.map((s) => s.id))
    const picks = chosen.map((id) => stores.find((s) => s.id === id)).filter(Boolean)
    if (picks.length === chosen.length) return picks
    refetch() // 목록을 연 뒤에 문을 닫은 식당이 있다
    throw new Error(tr('지금은 볼 수 없는 식당이 있어요. 다시 골라 주세요.'))
  })

  return (
    <MobileFrame as="main" wide>
      <div className="stamps sv">
        <div className="stamps-top">
          <button className="ow-back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/mypage'))} aria-label={tr('뒤로')}><Icon name="arrow-left" size={24} /></button>
          <h1>{tr('저장한 식당')}</h1>
        </div>

        {isError && !data ? (
          <EmptyState title={tr('저장한 식당을 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
        ) : !data ? (
          <ListWait className="stamps-wait" />
        ) : (
          <>
            <div className="sv-tabs" role="group" aria-label={tr('저장 종류')}>
              {KINDS.map(({ key, name }) => (
                <button key={key} type="button" aria-pressed={kind.key === key} onClick={() => setParams({ tab: key }, { replace: true })}>
                  <span>{tr(name)}</span><b>{savedAs(data, key).length}</b>
                </button>
              ))}
            </div>

            {list.length > 0 ? (
              <>
                <p className="sv-about">{tr(kind.about)}</p>
                <section className="card">
                  <ul className="stamps-stores">
                    {list.map((s) => {
                      const visits = data.places.find((p) => p.id === s.id)?.visits
                      const name = storeName(s.store_name)
                      return (
                        <StoreRow key={s.id} store={s} busy={busy} off={offToday?.[s.id]} event={events?.[s.id]}
                          note={[placeName(districtOf(s), s.emd), visits && tr('{visits}번 다녀왔어요', { visits })].filter(Boolean).join(' · ')}
                          onOpen={(id) => navigate(`/r/${id}`, { state: { fromApp: true } })}
                          action={picking ? tr('빼기') : tr('저장 풀기')}
                          label={picking ? tr('{store_name} 빼기', { store_name: name }) : tr('{store_name} 저장 풀기', { store_name: name })}
                          onAction={() => keep(s.id, kind.key, false)}>
                          {picking && (
                            <label className="sv-check">
                              <input type="checkbox" checked={chosen.includes(s.id)} aria-label={tr('{store_name} 투표에 넣기', { store_name: name })}
                                disabled={!s.shown || (chosen.length >= MAX_PICKS && !chosen.includes(s.id))} onChange={() => toggle(s.id)} />
                              <i><Icon name="check" size={18} /></i>
                            </label>
                          )}
                        </StoreRow>
                      )
                    })}
                  </ul>
                </section>
              </>
            ) : (
              <EmptyState title={tr('아직 저장한 식당이 없어요')} description={tr(kind.empty)} actionLabel={tr('식당 찾아보기')} onAction={() => navigate('/')} />
            )}

            {picking && (
              <div className="sv-foot">
                {off !== undefined
                  ? <p>{off || tr('지금은 같이 고르기를 쓸 수 없어요. 잠시 후 다시 시도해 주세요.')}</p>
                  : (
                    <Button size="lg" block disabled={chosen.length < 2 || start.isPending} onClick={make}>
                      <Icon name="share" size={20} />{chosen.length < 2 ? tr('2곳부터 투표를 만들 수 있어요') : tr('{count}곳으로 투표 만들기', { count: chosen.length })}
                    </Button>
                  )}
              </div>
            )}
          </>
        )}
      </div>
    </MobileFrame>
  )
}
