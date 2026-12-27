// 할 일: 지금 처리할 것과 정기적으로 확인할 것
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import AdminPageHead from '../components/AdminPageHead'
import RiskBanner from '../components/RiskBanner'
import { Card } from '../components/UsageParts'
import { AdminApi, todoQuery } from '../api/admin.api'
import { CHORES, SWITCHES } from '../lib/toolNames'
import { count, waited } from '../lib/usageFormat'
import './usage.css'
import './status.css'
import './tools.css'

const DAY = 86_400_000
const LICENSE_DAYS = 45 // 영업 자료는 한 달마다 새로 올린다. 이만큼 지나면 문을 닫은 식당이 섞인다
const NOW_ITEMS = [
  ['security', 'shield', '확인할 보안 변화', '내가 한 일이 맞는지 보세요', '/admin/security'],
  ['incidents', 'activity', '서비스 문제', '지금 멈췄거나 살펴볼 것이 있어요', '/admin/status'],
  ['rights', 'shield', '권리 침해 신고', '확인하는 동안 문제가 된 사진이나 글을 먼저 내리세요', '/admin/feedback'],
  ['inquiries', 'message', '답변을 기다리는 문의', '손님에게 답을 보내 주세요', '/admin/feedback'],
  ['reports', 'flag', '식당 정보 신고', '확인한 뒤 식당 정보를 고치거나 숨기세요', '/admin/feedback'],
  ['reviews', 'file-check', '서류 심사', '사장님이 승인을 기다려요', '/admin/reviews'],
  ['local', 'soup', '손님 추천 식당 확인', '소개할지 정하거나 다시 확인할 곳이 있어요', '/admin/local'],
]

function Now({ data }) {
  const items = NOW_ITEMS.filter(([key]) => data[key]?.n > 0) // local은 local_picks.sql을 적용한 뒤부터 온다
  const offs = SWITCHES.filter(([key]) => data.off.includes(key))
  if (!items.length && !offs.length) {
    return (
      <section className="status-now good" role="status">
        <Icon name="check" size={28} /><div><h2>지금 처리할 일이 없어요</h2><p>새 신고나 심사가 들어오면 여기에 나와요.</p></div>
      </section>
    )
  }
  return (
    <Card title="지금 처리할 일" wide>
      <ul className="tool-rows">
        {items.map(([key, icon, name, desc, to]) => (
          <li key={key}>
            <Link to={to}>
              <Icon name={icon} size={24} />
              <span><strong>{name}</strong><small>{desc}</small></span>
              <span className="tool-count"><b>{count(data[key].n)}건</b><small>{waited((Date.now() - Date.parse(data[key].since)) / 1000)}째</small></span>
              <Icon name="chevron-right" size={20} />
            </Link>
          </li>
        ))}
        {offs.map(([key, name]) => (
          <li key={key}>
            <Link to="/admin/notices"><Icon name="alert" size={24} /><span><strong>꺼 둔 기능: {name}</strong><small>문제가 풀렸으면 다시 켜세요</small></span><Icon name="chevron-right" size={20} /></Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** 동네 손맛은 영업 자료가 있어야 손님이 식당을 찾아 추천할 수 있다 */
function LicenseNotice() {
  const { data } = useQuery({ queryKey: ['admin', 'local', 'ready'], queryFn: () => AdminApi.getLocal('ready') })
  if (!data) return null
  const old = data.as_of && Date.now() - Date.parse(data.as_of) > LICENSE_DAYS * DAY
  if (data.licensed > 0 && !old) return null
  return (
    <Card title="동네 손맛 영업 자료" wide>
      <ul className="tool-rows">
        <li>
          <Link to="/admin/local">
            <Icon name="soup" size={24} />
            <span>
              <strong>{old ? '새 영업 자료를 올려 주세요' : '영업 자료를 올려야 추천을 받을 수 있어요'}</strong>
              <small>{old ? '오래된 자료라 문을 닫은 식당이 섞일 수 있어요' : '지금은 손님이 식당 이름을 찾아도 아무것도 나오지 않아요'}</small>
            </span>
            <Icon name="chevron-right" size={20} />
          </Link>
        </li>
      </ul>
    </Card>
  )
}

function Chores({ chores }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(null)
  const done = async (key) => {
    setBusy(key)
    try {
      await AdminApi.doneChore(key)
      await queryClient.invalidateQueries({ queryKey: todoQuery.queryKey })
      toast.success('확인한 날을 기록했습니다.')
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(null)
    }
  }
  return (
    <Card title="정기적으로 확인할 일" sub="할 날이 되면 알려 드려요" wide>
      <ul className="tool-chores">
        {CHORES.map(({ key, days, name, why, to, go }) => {
          const last = chores[key]
          const left = last ? Math.ceil((Date.parse(last) + days * DAY - Date.now()) / DAY) : 0
          const due = left <= 0
          return (
            <li key={key}>
              <div className="tool-chore-head">
                <strong>{name}</strong>
                <span className={`status-tone ${due ? 'warn' : 'good'}`}><Icon name={due ? 'alert' : 'check'} size={16} />{due ? '할 때예요' : `${left}일 뒤`}</span>
              </div>
              <p>{why}</p>
              <small>{days}일에 한 번 · {last ? `마지막 확인 ${new Date(last).toLocaleDateString('ko-KR')}` : '아직 확인한 적 없음'}</small>
              <div className="status-buttons">
                <Button size="sm" variant={due ? 'primary' : 'ghost'} disabled={busy === key} onClick={() => done(key)}>확인했어요</Button>
                {to && <Link className="btn btn-ghost btn-sm" to={to}>{go}</Link>}
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export default function AdminTodo() {
  const { data, isError, error, isFetching, dataUpdatedAt, refetch } = useQuery(todoQuery)
  return (
    <>
      <AdminPageHead title="할 일" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        {isError && !data ? (
          <EmptyState title="할 일을 불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !data ? <div className="ow-loading">불러오는 중…</div> : (
          <>
            <RiskBanner />
            <Now data={data} />
            <LicenseNotice />
            <Chores chores={data.chores} />
          </>
        )}
      </main>
    </>
  )
}
