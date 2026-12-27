// 지원사업·제도: 우리 지역에서 신청해 볼 만한 것과 곧 바뀌는 것
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import { openExternalLink } from '@/core/utils/openLink'
import { daysBetween, todayKst } from '@/shared/utils/day'
import OwnerPage from '../components/OwnerPage'
import { SupportApi } from '../api/support.api'
import { isFood, pickPrograms } from '../lib/support'
import { minWage } from '../lib/team'
import './owner.css'
import './supply.css'
import './desk.css'
import './support.css'

const PAGE = 5
const HIDDEN_KEY = 'owner-support-hidden'
const readHidden = () => {
  try { return JSON.parse(localStorage.getItem(HIDDEN_KEY)) ?? [] } catch { return [] }
}

function Program({ p, today, onHide }) {
  const left = p.due_end ? daysBetween(today, p.due_end) : null
  return (
    <article className="card desk-card sp-card">
      <div className="sp-top">
        {left !== null && <span className={`sp-badge ${left <= 7 ? 'hot' : ''}`}>{left === 0 ? '오늘 마감' : `D-${left}`}</span>}
        {isFood(p) && <span className="sp-badge food">음식점</span>}
        <span className="sp-org">{p.org}</span>
      </div>
      <h3>{p.name}</h3>
      {p.summary && <p className="sp-summary">{p.summary}</p>}
      <dl className="sp-facts">
        {p.target && <><dt>대상</dt><dd>{p.target}</dd></>}
        {p.due_text && <><dt>신청</dt><dd>{p.due_text}</dd></>}
      </dl>
      <div className="sp-buttons">
        <Button onClick={() => openExternalLink(p.url)}>원문 보기</Button>
        <Button variant="ghost" onClick={() => onHide(p.id)}>관심 없어요</Button>
      </div>
    </article>
  )
}

function Section({ title, list, today, onHide }) {
  const [limit, setLimit] = useState(PAGE)
  if (!list.length) return null
  return (
    <section className="sp-section">
      <h2>{title} <b>{list.length}</b></h2>
      <div className="sp-grid">{list.slice(0, limit).map((p) => <Program key={p.id} p={p} today={today} onHide={onHide} />)}</div>
      {list.length > limit && <Button variant="ghost" block onClick={() => setLimit(limit + 10)}>더 보기 ({list.length - limit})</Button>}
    </section>
  )
}

/** staff: 직원 기록. 못 불러왔으면 null */
export default function SupportPrograms({ store, staff, onOpen }) {
  const today = todayKst()
  const [hidden, setHidden] = useState(readHidden)
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['owner', 'support', store.province], queryFn: () => SupportApi.get(store.province), staleTime: 60 * 60 * 1000,
  })
  const keep = (next) => {
    setHidden(next)
    try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(next)) } catch { /* 저장하지 못해도 이번에는 숨긴다 */ }
  }
  const picked = pickPrograms(data ?? [], store, hidden)
  const working = staff?.filter((p) => !p.leftOn).length ?? 0
  const nextYear = Number(today.slice(0, 4)) + 1
  const wage = minWage(nextYear)
  const checked = data?.[0]?.checked
  const onHide = (id) => keep([...hidden, id])

  let body
  if (isLoading) body = <div className="ow-loading">지원사업을 불러오는 중…</div>
  else if (isError && !data) body = <EmptyState title="불러오지 못했어요" description="네트워크 연결을 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={() => refetch()} />
  else if (!data.length) body = <p className="field-hint">지금 보여 드릴 지원사업이 없어요. 자료는 매일 아침 새로 받아요.</p>
  else {
    body = (
      <>
        <Section title="기한이 있어요" list={picked.dated} today={today} onHide={onHide} />
        <Section title="우리 지역" list={picked.local} today={today} onHide={onHide} />
        <Section title="전국" list={picked.national} today={today} onHide={onHide} />
      </>
    )
  }

  return (
    <OwnerPage title="지원사업" sub="신청해 볼 만한 것을 골랐어요">
      <section className="card desk-card">
        <h2>우리 가게 기준</h2>
        <div className="desk-chips">
          {[store.sigungu ?? store.province, '소상공인', working > 0 && `직원 ${working}명`].filter(Boolean)
            .map((text) => <span key={text} className="sp-badge">{text}</span>)}
        </div>
        {working >= 5 && <p className="field-hint">음식점은 상시근로자가 5명 미만이어야 소상공인이에요. 조건을 꼭 확인하세요.</p>}
        <p className="field-hint">받을 수 있는지는 사업마다 달라요. 신청 전에 원문에서 조건과 기한을 확인하세요.</p>
      </section>
      {wage > minWage(nextYear - 1) && (
        <section className="card desk-card">
          <h2>{nextYear}년 최저임금은 시간당 {wage.toLocaleString()}원</h2>
          <p className="field-hint">{nextYear}년 1월 1일부터예요. 직원 시급을 확인해 주세요.</p>
          <Button variant="ghost" onClick={() => onOpen('staff')}>직원 현황 보기</Button>
        </section>
      )}
      {body}
      {picked.hidden > 0 && <Button variant="ghost" block onClick={() => keep([])}>숨긴 {picked.hidden}건 다시 보기</Button>}
      {checked && <p className="field-hint">출처: 행정안전부 보조금24(공공데이터포털) · {checked}에 받음</p>}
    </OwnerPage>
  )
}
