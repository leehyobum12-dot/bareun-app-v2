// 회원 관리: 찾아서 글쓰기를 멈추거나 푼다. 목록을 열어 본 것은 접속기록에 남는다
import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useDebounce } from '@/shared/hooks/useDebounce'
import Button from '@/shared/ui/Button'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import AdminModal from '../components/AdminModal'
import AdminPageHead from '../components/AdminPageHead'
import { AdminApi } from '../api/admin.api'
import { count, timeLabel } from '../lib/usageFormat'
import './usage.css'
import './status.css'
import './tools.css'

const DAYS = [[1, '1일'], [7, '7일'], [30, '30일'], [null, '풀 때까지']]
const TYPES = { admin: '관리자', owner: '사장님' }
const PROVIDERS = { google: '구글', kakao: '카카오' }

function BlockDialog({ member, onClose, onDone }) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [days, setDays] = useState(7)
  const [busy, setBusy] = useState(false)
  const name = member.nickname || member.email
  const send = async () => {
    setBusy(true)
    try {
      await AdminApi.blockMember(member.id, reason.trim(), days)
      toast.success('이용을 멈췄습니다.')
      await onDone()
    } catch (e) { toast.error(e.message); setBusy(false) }
  }
  return (
    <AdminModal title="이용 멈추기" onClose={() => !busy && onClose()}>
      <div className="admin-reject">
        <p><strong>{name}</strong> 님의 글쓰기(식당 추천, 메뉴 알리기, 신고, 같이 고르기, 가게 글)를 멈춥니다. 보기, 저장, 문의, 탈퇴는 그대로 할 수 있어요.</p>
        <div className="tool-filters tool-days" role="group" aria-label="기간">
          {DAYS.map(([value, label]) => (
            <button key={label} type="button" className={`chip ${days === value ? 'on' : ''}`} aria-pressed={days === value} onClick={() => setDays(value)}>{label}</button>
          ))}
        </div>
        <textarea rows={3} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="사유" placeholder="사유를 적어 주세요. 예) 광고 글을 여러 번 올림" />
        <div className="admin-actions">
          <Button variant="ghost" block disabled={busy} onClick={onClose}>취소</Button>
          <Button variant="danger" block disabled={busy || reason.trim().length < 2} onClick={send}>{busy ? '처리 중…' : '멈추기'}</Button>
        </div>
      </div>
    </AdminModal>
  )
}

function Member({ member: m, onBlock, onUnblock }) {
  const activity = [['추천', m.picks], ['메뉴 알림', m.tips], ['신고', m.reports], ['가게', m.stores]].filter(([, n]) => n > 0)
  return (
    <li>
      <span>
        <strong>{m.nickname || '이름 없음'}{TYPES[m.user_type] && <span className="status-kind">{TYPES[m.user_type]}</span>}</strong>
        <small>{m.email}</small>
        <small>{[PROVIDERS[m.provider] ?? m.provider, `${timeLabel(m.created_at)} 가입`, m.last_sign_in_at && `마지막 로그인 ${timeLabel(m.last_sign_in_at)}`].filter(Boolean).join(' · ')}</small>
        {activity.length > 0 && <small>{activity.map(([label, n]) => `${label} ${count(n)}`).join(' · ')}</small>}
        {m.blocked && <small className="tool-reports">{m.until ? `${timeLabel(m.until)}까지 멈춤` : '풀 때까지 멈춤'} · {m.reason}</small>}
      </span>
      {m.user_type === 'admin' ? null : m.blocked
        ? <Button size="sm" variant="ghost" onClick={() => onUnblock(m)}>풀기</Button>
        : <Button size="sm" variant="danger-ghost" onClick={() => onBlock(m)}>멈추기</Button>}
    </li>
  )
}

export default function AdminMembers() {
  const toast = useToast()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const query = useDebounce(text.trim(), 400)
  const [blocked, setBlocked] = useState(false)
  const [page, setPage] = useState(0)
  const [target, setTarget] = useState(null)
  const { data, isError, error, isFetching, dataUpdatedAt, refetch } = useQuery({
    queryKey: ['admin', 'members', { query, blocked, page }],
    queryFn: () => AdminApi.findMembers({ query, blocked, page }),
    placeholderData: keepPreviousData,
    staleTime: 0,
  })
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1
  const changed = () => Promise.all([refetch(), queryClient.invalidateQueries({ queryKey: ['admin', 'logs'] })])
  const unblock = async (m) => {
    if (!(await confirm(`${m.nickname || m.email} 님의 이용 제한을 풀까요?`, { confirmLabel: '풀기' }))) return
    try {
      const done = await AdminApi.unblockMember(m.id)
      toast.success(done ? '풀었습니다.' : '이미 풀려 있습니다.')
      await changed()
    } catch (e) { toast.error(e.message) }
  }

  return (
    <>
      <AdminPageHead title="회원" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        <div className="tool-search">
          <Icon name="search" size={20} />
          <input className="input" value={text} onChange={(e) => { setText(e.target.value); setPage(0) }} maxLength={50} enterKeyHint="search"
            placeholder="이름이나 이메일" aria-label="회원 찾기" />
        </div>
        <div className="scroll-x tool-filters" role="group" aria-label="조건">
          {[[false, '전체'], [true, '멈춘 회원']].map(([key, label]) => (
            <button key={label} type="button" className={`chip ${blocked === key ? 'on' : ''}`} aria-pressed={blocked === key} onClick={() => { setBlocked(key); setPage(0) }}>{label}</button>
          ))}
        </div>
        {isError && !data ? (
          <EmptyState title="회원을 불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !data ? <div className="ow-loading">불러오는 중…</div> : !data.rows.length ? (
          <EmptyState title={blocked ? '멈춘 회원이 없어요' : '맞는 회원이 없어요'} description={blocked ? '멈춘 회원은 여기에서 풀 수 있어요.' : '다른 이름이나 이메일로 찾아 보세요.'} />
        ) : (
          <section className="usage-card">
            <p className="usage-sub" role="status">{count(data.total)}명</p>
            <ul className="tool-members">
              {data.rows.map((m) => <Member key={m.id} member={m} onBlock={setTarget} onUnblock={unblock} />)}
            </ul>
            {pages > 1 && (
              <nav className="tool-pages" aria-label="쪽">
                <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</Button>
                <span>{count(page + 1)} / {count(pages)}</span>
                <Button size="sm" variant="ghost" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>다음</Button>
              </nav>
            )}
          </section>
        )}
        <p className="tool-hint">회원 목록을 열면 접속 · 개인정보 조회 기록에 남아요. 필요한 때에만 열어 주세요.</p>
      </main>
      {target && <BlockDialog member={target} onClose={() => setTarget(null)} onDone={async () => { setTarget(null); await changed() }} />}
    </>
  )
}
