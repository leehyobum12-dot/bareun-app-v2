// 동네 손맛 (/local): 인증은 없지만 손님이 추천한 식당과 백년가게
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Button from '@/shared/ui/Button'
import Dish from '@/shared/ui/Dish'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useAuth } from '@/domains/auth'
import { useAppState } from '@/shared/hooks/useAppState'
import { DISTRICTS } from '@/shared/constants/region'
import { ListWait } from '@/shared/ui/loading/Loading'
import LocalFrame from '../components/LocalFrame'
import { useLocalList } from '../hooks/useLocal'
import { bizName, menuName, placeName, rich, storeName, tr } from '@/core/i18n'

function StoreCard({ store: s }) {
  const quote = s.lines[0]?.text
  return (
    <li>
      <Link to={`/local/${s.id}`} className="lc-card">
        <span className="lc-card-head">
          <Dish store={s} />
          <span><strong>{storeName(s.store_name)}</strong><small>{[s.main_menu ? menuName(s.main_menu) : bizName(s.biz_type), placeName(s.si, s.emd)].filter(Boolean).join(' · ')}</small></span>
          <Icon name="chevron-right" size={20} />
        </span>
        {quote && <q className="lc-quote">{quote}</q>}
        <span className="lc-card-foot">
          {s.heritage && <b>{tr('백년가게')}</b>}
          {s.picks > 0 && <b>{tr('{picks}명 추천', { picks: s.picks })}</b>}
          <span>{tr('영업 신고 {licensed_year}년', { licensed_year: s.licensed_year })}</span>
        </span>
      </Link>
    </li>
  )
}

export default function Local() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { data, isError, refetch } = useLocalList()
  const off = useAppState().off.local
  const [params, setParams] = useSearchParams()
  const area = DISTRICTS.slice(1).includes(params.get('area')) ? params.get('area') : DISTRICTS[0]
  const stores = data?.filter((s) => area === DISTRICTS[0] || s.si === area)
  const recommend = () => (user ? navigate('/local/new') : navigate('/login', { state: { feature: 'local' } }))

  return (
    <LocalFrame title={tr('동네 손맛')} back="/" wide>
      <div className="lc-hero">
        <div className="lc-in lc-in--wide">
          <h2>{rich('손님이 알려 주고, <br>우리가 확인했어요')}</h2>
          <p className="lc-notice"><Icon name="message" size={20} /><span>{rich('여기 식당은 <b>인증 식당이 아니에요.</b> 영업 중인지는 확인했지만, 위생 등급과 나트륨은 확인하지 않았어요.')}</span></p>
        </div>
      </div>
      <div className="lc-in lc-in--wide lc-body">
        {data?.length > 0 && (
          <div className="lc-areas" role="group" aria-label={tr('지역')}>
            {DISTRICTS.map((d, i) => (
              <button key={d} type="button" className={`chip ${area === d ? 'on' : ''}`} aria-pressed={area === d} onClick={() => setParams(i ? { area: d } : {}, { replace: true })}>{i ? placeName(d) : tr('전체')}</button>
            ))}
          </div>
        )}
        {isError && !data ? (
          <EmptyState title={tr('동네 손맛을 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
        ) : !data ? <ListWait className="lc-wait" /> : !stores.length ? (
          <EmptyState title={data.length ? tr('{area}에는 아직 없어요', { area: placeName(area) }) : tr('아직 소개한 식당이 없어요')} description={tr('음식에 정성을 들이는 동네 식당을 아신다면 추천해 주세요. 서로 다른 손님 3명이 추천하면 확인한 뒤 소개해요.')} />
        ) : (
          <ul className="lc-list">{stores.map((s) => <StoreCard key={s.id} store={s} />)}</ul>
        )}
        <section className="lc-rules">
          <h2>{tr('이렇게 골라요')}</h2>
          <ul>
            <li><Icon name="check" size={18} />{tr('광고비를 받지 않아요. 돈을 내고 들어오거나 위로 올라올 수 없어요.')}</li>
            <li><Icon name="check" size={18} />{tr('추천이 많다고 먼저 보여 주지 않아요. 순서는 날마다 바뀌어요.')}</li>
            <li><Icon name="check" size={18} />{tr('가입한 지 7일이 지난 서로 다른 손님 3명이 추천하거나 백년가게로 지정된 곳만, 행정처분 기록을 조회한 뒤 소개해요.')}</li>
          </ul>
        </section>
      </div>
      <div className="lc-cta">
        <div className="lc-in">
          {off !== undefined ? <p>{off || tr('지금은 식당 추천을 받지 않고 있어요.')}</p> : <Button size="lg" block onClick={recommend}><Icon name="plus" size={20} />{tr('아는 식당 추천하기')}</Button>}
        </div>
      </div>
    </LocalFrame>
  )
}
