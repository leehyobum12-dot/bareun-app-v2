// 친구와 채팅: 열고 닫기, 신고 처리, 이용 제한. 대화는 볼 수 없고 회원이 신고하며 고른 메시지만 보인다
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { useToast } from '@/shared/ui/ToastProvider'
import { REASONS } from '@/domains/friends/lib/friends'
import AdminPageHead from '../components/AdminPageHead'
import { Card } from '../components/UsageParts'
import { AdminApi } from '../api/admin.api'
import './usage.css'
import './status.css'
import './tools.css'

const when = (at) => new Date(at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const BANS = [['none', '제한 없이 끝내기'], ['7', '7일 제한'], ['30', '30일 제한'], ['long', '계속 제한']]
const untilText = (until) => (until ? `${when(until)}까지` : '풀 때까지')

function Report({ report: r, run, busy }) {
  const confirm = useConfirm()
  const [reason, setReason] = useState('')
  const close = async (ban, label) => {
    if (ban !== 'none' && !(await confirm(`${r.name} 님을 ${label}할까요?\n\n친구 초대와 메시지만 막고, 이유를 그대로 알려요.`, { danger: true, confirmLabel: label }))) return
    await run(() => AdminApi.closeFriendReport(r.id, ban, reason.trim()), '처리하고 신고한 회원에게 알렸습니다.')
  }
  return (
    <article className="usage-card tool-item">
      <div className="tool-item-head">
        <strong>{r.name}</strong>
        <span className="status-tone bad">{REASONS[r.reason]}</span>
        {r.before > 0 && <span className="status-tone warn">다른 신고 {r.before}건</span>}
        {r.ban && <span className="status-tone warn">제한 중 ({untilText(r.ban.until)})</span>}
        {r.left && <span className="status-tone">탈퇴함</span>}
      </div>
      <small>{when(r.at)} 신고</small>
      {r.note && <p>신고한 회원의 말: {r.note}</p>}
      {r.messages.length > 0 && <ul className="tool-quotes">{r.messages.map((m) => <li key={m.at}><span><q>{m.text}</q><small>{when(m.at)}</small></span></li>)}</ul>}
      <label className="label" htmlFor={`why-${r.id}`}>이유 (제한하면 그 회원에게 그대로 보여요)</label>
      <input id={`why-${r.id}`} className="input" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="admin-actions">
        {BANS.filter(([ban]) => ban === 'none' || !r.left).map(([ban, label]) => <Button key={ban} size="sm" variant={ban === 'long' ? 'danger-ghost' : 'ghost'} disabled={busy || reason.trim().length < 2} onClick={() => close(ban, label)}>{label}</Button>)}
      </div>
    </article>
  )
}

export default function AdminFriends() {
  const confirm = useConfirm()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const { data, isError, error, isFetching, dataUpdatedAt, refetch } = useQuery({ queryKey: ['admin', 'friends'], queryFn: AdminApi.getFriends, staleTime: 0 })
  const run = async (work, message) => {
    setBusy(true)
    try {
      await work()
      toast.success(message)
    } catch (e) {
      toast.error(e.message)
    }
    await queryClient.invalidateQueries({ queryKey: ['admin', 'friends'] })
    setBusy(false)
  }
  const set = async (open, chat, question, confirmLabel) => {
    if (await confirm(question, { danger: confirmLabel === '닫기', confirmLabel })) await run(() => AdminApi.openFriends(open, chat), '바꿨습니다.')
  }
  return (
    <>
      <AdminPageHead title="친구와 채팅" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        {isError && !data ? <EmptyState title="불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
          : !data ? <div className="ow-loading">불러오는 중…</div> : (
            <>
              <Card title={data.chat ? '친구와 채팅이 열려 있어요' : data.open ? '친구만 열려 있어요' : '닫혀 있어요'} sub={`별명을 정한 회원 ${data.people}명 · 친구 ${data.pairs}쌍 · 최근 7일 대화한 친구 ${data.week}쌍`} wide>
                <div className="admin-actions">
                  {data.open ? <Button variant="ghost" disabled={busy} onClick={() => set(false, false, '친구와 채팅을 모두 닫을까요?\n\n회원은 친구 목록과 대화를 볼 수 없어요. 받은 신고는 그대로 남아요.', '닫기')}>모두 닫기</Button>
                    : <Button variant="ghost" disabled={busy} onClick={() => set(true, false, '모든 회원에게 친구를 열까요?\n\n초대와 식당 보내기만 열려요. 처리방침을 확정하고, 신고를 볼 사람을 정한 뒤에 열어 주세요.', '열기')}>친구 열기</Button>}
                  {data.open && (data.chat ? <Button variant="ghost" disabled={busy} onClick={() => set(true, false, '채팅만 닫을까요?\n\n글은 보낼 수 없고, 친구와 식당 보내기는 남아요.', '닫기')}>채팅 닫기</Button>
                    : <Button variant="ghost" disabled={busy} onClick={() => set(true, true, '채팅을 열까요?\n\n친구끼리 글을 주고받을 수 있어요. 신고를 날마다 볼 수 있을 때 열어 주세요.', '열기')}>채팅 열기</Button>)}
                </div>
              </Card>
              <p className="tool-hint">대화는 관리자도 볼 수 없어요. 회원이 신고하면서 고른 메시지만 보이고, 이 화면을 본 기록이 남아요.</p>
              {data.reports.length ? <div className="tool-items">{data.reports.map((r) => <Report key={r.id} report={r} run={run} busy={busy} />)}</div> : <EmptyState title="처리할 신고가 없어요" />}
              {data.bans.length > 0 && (
                <Card title="이용을 제한한 회원" wide>
                  <ul className="tool-quotes">
                    {data.bans.map((b) => <li key={b.id}><span>{b.name}<small>{untilText(b.until)} · {b.reason}</small></span><Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => AdminApi.unbanFriend(b.id), '제한을 풀었습니다.')}>풀기</Button></li>)}
                  </ul>
                </Card>
              )}
            </>
          )}
      </main>
    </>
  )
}
