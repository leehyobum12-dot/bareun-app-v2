// 동네 손맛 식당 소개 (/local/:id)
import { useNavigate, useParams } from 'react-router-dom'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { Soban } from '@/shared/ui/Dish'
import { useToast } from '@/shared/ui/ToastProvider'
import { useAppState } from '@/shared/hooks/useAppState'
import { openDriveNavigation, openPlaceSearch } from '@/core/utils/openLink'
import LocalFrame from '../components/LocalFrame'
import { LocalApi } from '../api/local.api'
import { useLocalChange, useLocalList, useMyLocal } from '../hooks/useLocal'
import { dayText, placeOf, TAGS } from '../lib/local'

function Fact({ known = true, title, children }) {
  return <li className={known ? '' : 'unknown'}><i><Icon name={known ? 'check' : 'minus'} size={18} /></i><div><strong>{title}</strong><p>{children}</p></div></li>
}

/** 추천을 보태거나 기대와 달랐다고 알리기 */
function Voice({ store: s }) {
  const navigate = useNavigate()
  const toast = useToast()
  const { data: mine, isError, refetch, signedIn } = useMyLocal()
  const off = useAppState().off.local !== undefined
  const picked = mine?.picks.some((p) => p.store_id === s.id)
  const doubted = Boolean(mine?.doubts.includes(s.id))
  const doubt = useLocalChange((on) => LocalApi.doubt(s.id, on), (on) => toast.success(on ? '알려 주셔서 고맙습니다. 의견이 모이면 다시 확인할게요.' : '의견을 거뒀어요.'))
  const go = (run) => (signedIn ? run() : navigate('/login', { state: { feature: 'local', storeId: s.id } }))

  if (signedIn && isError && !mine) return <div className="lc-voice"><p>내 추천을 불러오지 못했어요.</p><Button variant="ghost" onClick={() => refetch()}>다시 시도</Button></div>
  return (
    <section className="lc-voice">
      <h3>다녀오셨나요?</h3>
      {picked ? (
        <Button variant="ghost" block onClick={() => navigate('/local/mine')}><Icon name="check" size={20} />내가 추천한 식당이에요</Button>
      ) : (
        <div>
          {!off && <Button block disabled={signedIn && !mine} onClick={() => go(() => navigate('/local/new', { state: { store: { no: s.no, store_name: s.store_name, si: s.si, emd: s.emd } } }))}>나도 추천해요</Button>}
          <Button variant="ghost" block disabled={doubt.isPending || (signedIn && !mine)} aria-pressed={doubted} onClick={() => go(() => doubt.mutate(!doubted))}>{doubted && <Icon name="check" size={18} />}기대와 달랐어요</Button>
        </div>
      )}
      <p>&lsquo;기대와 달랐어요&rsquo;는 관리자만 보고, 여러 분이 누르면 다시 확인해요.</p>
    </section>
  )
}

export default function LocalDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, isError, refetch } = useLocalList()
  const s = data?.find((x) => String(x.id) === id)
  const located = Boolean(s?.lat && s?.lng)

  return (
    <LocalFrame title="추천 식당" back="/local">
      {isError && !data ? (
        <div className="lc-in lc-body"><EmptyState title="식당을 불러오지 못했어요" description="인터넷 연결을 확인한 뒤 다시 시도해 주세요." actionLabel="다시 시도" onAction={() => refetch()} /></div>
      ) : !data ? <p className="lc-wait" role="status">불러오는 중이에요.</p> : !s ? (
        <div className="lc-in lc-body"><EmptyState title="지금은 소개하지 않는 식당이에요" description="문을 닫았거나 다시 확인하고 있을 수 있어요." actionLabel="동네 손맛 보기" onAction={() => navigate('/local', { replace: true })} /></div>
      ) : (
        <>
          <div className="lc-dish"><Soban store={s} /></div>
          <article className="lc-in lc-sheet">
            <div className="lc-name">
              <span className="lc-label"><Icon name="message" size={14} />{s.heritage ? '백년가게' : '손님 추천'} · 인증 식당 아님</span>
              <h2>{s.store_name}</h2>
              <p>{[s.main_menu ?? s.biz_type, placeOf(s)].filter(Boolean).join(' · ')}</p>
            </div>
            {s.picks > 0 && (
              <section>
                <h3>손님 {s.picks}명이 추천했어요</h3>
                {s.tags.length > 0 && <ul className="lc-tags" aria-label="좋았던 점">{s.tags.map((t) => <li key={t}>{TAGS[t]}</li>)}</ul>}
                {s.lines.map((l, i) => <blockquote key={i} className="lc-quote"><q>{l.text}</q><small>{dayText(l.on)}에 추천</small></blockquote>)}
              </section>
            )}
            <section className="lc-facts">
              <h3>우리가 확인한 것</h3>
              <ul>
                <Fact title="영업 중이에요">{dayText(s.open_as_of)} 정부 인허가 자료 기준</Fact>
                <Fact title={`${s.licensed_year}년에 영업 신고했어요`}>신고한 뒤 주인이나 자리가 바뀌었을 수도 있어요.</Fact>
                {s.heritage && <Fact title="백년가게로 지정됐어요">소상공인시장진흥공단이 오래 이어 온 가게로 지정한 곳이에요. 위생을 심사한 것은 아니에요.</Fact>}
                {s.penalty_checked_on && <Fact title="공개된 행정처분이 없어요">{dayText(s.penalty_checked_on)} 식약처 자료 기준</Fact>}
                <Fact known={false} title="위생 등급과 나트륨은 몰라요">인증 식당이 아니라서 확인한 자료가 없어요.</Fact>
              </ul>
            </section>
            <Voice store={s} />
            <section>
              <h3>주소</h3>
              <p className="lc-address">{s.road_name ?? s.lot_num}</p>
              <button type="button" className="lc-link" onClick={() => navigate('/help')}><Icon name="flag" size={18} />정보가 달라요</button>
            </section>
          </article>
          <div className="lc-cta">
            <div className="lc-in">
              {located
                ? <Button size="lg" block onClick={() => openDriveNavigation({ name: s.store_name, lat: s.lat, lng: s.lng })}><Icon name="navigation" size={20} />길찾기</Button>
                : <Button size="lg" block onClick={() => openPlaceSearch(`${s.store_name} ${placeOf(s)}`)}><Icon name="map" size={20} />카카오맵에서 찾기</Button>}
            </div>
          </div>
        </>
      )}
    </LocalFrame>
  )
}
