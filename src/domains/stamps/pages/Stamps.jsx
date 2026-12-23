// 내 밥도장 (/stamps): 내 등급, 이번 달 목표, 전문 뱃지, 모은 도장, 저장한 식당, 최근 다녀온 곳
import { useNavigate } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import EmptyState from '@/shared/ui/EmptyState'
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import { districtOf } from '@/shared/constants/region'
import { useStamps } from '../hooks/useStamps'
import GradeCard from '../components/GradeCard'
import { countStamps, gradeOf, GUIDE, guideBadges, MONTH_GOAL, monthGoal } from '../lib/stamps'
import '../components/stamps.css'

const day = (on) => {
  const [y, m, d] = on.split('-').map(Number)
  return `${y === new Date().getFullYear() ? '' : `${y}년 `}${m}월 ${d}일`
}

function StoreRow({ store, note, onOpen, action, label, onAction, busy }) {
  const text = (
    <>
      <Dish store={store} />
      <span><strong>{store.store_name}</strong><small>{store.shown ? note : `${note} · 지금은 볼 수 없는 식당`}</small></span>
    </>
  )
  return (
    <li>
      {store.shown
        ? <button type="button" className="st-open" onClick={() => onOpen(store.id)}>{text}</button>
        : <div className="st-open st-gone">{text}</div>}
      <button type="button" className="st-remove" disabled={busy} onClick={onAction} aria-label={label}>{action}</button>
    </li>
  )
}

function StampGrid({ list }) {
  return (
    <ul className="stamps-grid">
      {list.map((s) => (
        <li key={s.key} className={s.done ? 'on' : ''}>
          <span className="stamp">{s.dish ? <Dish kind={s.dish} /> : <Icon name={s.icon} size={32} />}{s.level > 0 && <b aria-hidden="true">{s.level}</b>}</span>
          <strong>{s.name}<span className="sr-only">{s.done ? ' 받음' : ' 아직 못 받음'}</span></strong>
          <small>{s.text}</small>
        </li>
      ))}
    </ul>
  )
}

export default function Stamps() {
  const navigate = useNavigate()
  const { data, isError, refetch, busy, save, removeVisit } = useStamps()
  const openStore = (id) => navigate(`/r/${id}`, { state: { fromApp: true } })
  const stamps = data && countStamps(data)
  const guides = data && guideBadges(data)
  const goal = data && monthGoal(data)

  return (
    <MobileFrame as="main" wide>
      <div className="stamps">
        <div className="stamps-top">
          <button className="ow-back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/mypage'))} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>
          <h1>내 밥도장</h1>
        </div>

        {isError && !data ? (
          <EmptyState title="기록을 불러오지 못했어요" description="인터넷 연결을 확인한 뒤 다시 시도해 주세요." actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !data ? (
          <p className="stamps-wait" role="status">불러오는 중이에요.</p>
        ) : (
          <>
            <GradeCard grade={gradeOf(data)} />

            <section className="card st-goal">
              <div>
                <h2>{Number(data.today.slice(5, 7))}월 목표</h2>
                <p className="stamps-hint">
                  {goal.have >= MONTH_GOAL ? `이번 달 목표를 이뤘어요! 새로운 식당 ${goal.have}곳에 다녀왔어요.` : `처음 가는 식당 ${MONTH_GOAL}곳에 다녀오기. ${goal.have ? '한 곳만 더 가면 돼요.' : '못 채워도 잃는 것은 없어요.'}`}
                  {goal.months > 0 && ` 지금까지 ${goal.months}달 이뤘어요.`}
                </p>
              </div>
              <ol className="st-cells" aria-label={`${MONTH_GOAL}곳 가운데 ${Math.min(goal.have, MONTH_GOAL)}곳`}>
                {Array.from({ length: MONTH_GOAL }, (_, i) => <li key={i} className={goal.have > i ? 'on' : ''}><i>{goal.have > i ? <Icon name="check" size={22} /> : i + 1}</i></li>)}
              </ol>
              {goal.have < MONTH_GOAL && <button type="button" className="st-find" onClick={() => navigate('/')}>새 식당 찾아보기</button>}
            </section>

            <dl className="stamps-sum">
              <div><dt>다녀온 끼니</dt><dd>{stamps.total}</dd></div>
              <div><dt>다녀온 식당</dt><dd>{data.places.length}</dd></div>
              <div><dt>단골 식당</dt><dd>{stamps.regulars}</dd></div>
            </dl>

            <section className="card st-guides">
              <h2>전문 뱃지 · 동네 길잡이</h2>
              {guides.length > 0 && <StampGrid list={guides} />}
              <p className="stamps-hint">한 동네에서 서로 다른 식당 {GUIDE.join('곳, ')}곳에 다녀오면 받아요. 같은 식당은 한 번만 세요.</p>
            </section>

            <section className="card">
              <h2>모은 도장</h2>
              <StampGrid list={stamps.list} />
              {!stamps.total && <p className="stamps-hint">식당에 다녀온 뒤 가게 상세에서 &lsquo;다녀왔어요&rsquo;를 누르면 첫 도장을 찍어 드려요.</p>}
            </section>

            <section className="card">
              <h2>저장한 식당 {data.saved.length > 0 && <span>{data.saved.length}</span>}</h2>
              {data.saved.length ? (
                <ul className="stamps-stores">
                  {data.saved.map((s) => (
                    <StoreRow key={s.id} store={s} note={[districtOf(s), s.emd].filter(Boolean).join(' ')} onOpen={openStore} busy={busy}
                      action="저장 풀기" label={`${s.store_name} 저장 풀기`} onAction={() => save(s.id, false)} />
                  ))}
                </ul>
              ) : <p className="stamps-hint">마음에 드는 식당을 저장하면 인증이나 영업시간이 바뀔 때 알려 드려요.</p>}
            </section>

            {data.recent.length > 0 && (
              <section className="card">
                <h2>최근 다녀온 곳</h2>
                <ul className="stamps-stores">
                  {data.recent.map((v) => (
                    <StoreRow key={v.id} store={v.store} note={day(v.on)} onOpen={openStore} busy={busy} action="지우기" label={`${v.store.store_name} ${day(v.on)} 기록 지우기`}
                      onAction={() => window.confirm('이 기록을 지울까요?\n도장, 뱃지, 등급도 그만큼 줄어들 수 있어요.') && removeVisit(v.id)} />
                  ))}
                </ul>
              </section>
            )}
            <p className="stamps-note">저장과 기록은 나만 볼 수 있어요. 직접 누른 기록이라 방문을 확인한 것은 아니에요.</p>
          </>
        )}
      </div>
    </MobileFrame>
  )
}
