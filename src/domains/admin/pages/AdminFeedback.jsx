// 신고 · 문의: 손님이 보낸 것을 확인하고 답한다
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/core/lib/supabase'
import { KIND_NAMES, reasonName, STATUS_NAMES } from '@/domains/support/lib/feedback'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import { useToast } from '@/shared/ui/ToastProvider'
import AdminPageHead from '../components/AdminPageHead'
import { AdminApi } from '../api/admin.api'
import { timeLabel } from '../lib/usageFormat'
import './usage.css'
import './status.css'
import './tools.css'

const PAGE = 30
const HINTS = {
  report: '가게에 전화하거나 공공자료로 확인한 뒤 식당 정보를 고치세요.',
  rights: '먼저 문제가 된 사진이나 글을 내리고, 적어 준 연락처로 직접 답하세요. 여기에 적은 글은 보내지지 않고 기록으로만 남아요.',
}

function Item({ item: f, onDone }) {
  const toast = useToast()
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const inquiry = f.kind === 'inquiry'
  const open = f.status === 'open'

  const close = async (status) => {
    setBusy(true)
    try {
      await AdminApi.closeFeedback(f.id, status, reply)
      // 답변은 손님이 앱에서 본다. 알림에는 내용을 싣지 않는다
      if (f.user_id && (inquiry || reply.trim())) {
        await supabase.functions.invoke('send-push', {
          body: { userIds: [f.user_id], title: inquiry ? '문의에 답변이 왔어요' : '신고를 처리했어요', body: '신고 · 문의에서 확인해 주세요.', deeplink: '/help' },
        }).catch(() => {})
      }
      toast.success(inquiry ? '답변을 보냈습니다.' : '처리했습니다.')
      await onDone()
    } catch (e) {
      toast.error(e.message)
      setBusy(false)
      onDone() // 다른 관리자가 먼저 처리했을 수 있다
    }
  }

  return (
    <article className="usage-card tool-item">
      <div className="tool-item-head">
        <span className="status-kind">{KIND_NAMES[f.kind]}</span>
        <strong>{reasonName(f.kind, f.reason)}</strong>
        {!open && <span className={`status-tone ${f.status === 'done' ? 'good' : 'none'}`}>{STATUS_NAMES[f.status]}</span>}
      </div>
      {f.store_name && <p><Link to={`/admin/places/${f.restaurant_id}`}>{f.store_name}</Link>{f.is_closed && ' (숨긴 식당)'}</p>}
      {f.body && <p className="tool-body">{f.body}</p>}
      {f.contact && <p className="tool-contact">연락처: {f.contact}</p>}
      <small>{timeLabel(f.created_at)} · {f.nickname ?? (f.kind === 'rights' ? '연락처로 답하기' : '비회원')}</small>
      {!open ? f.reply && <p className="tool-reply"><b>{f.kind === 'rights' ? '메모' : '답변'}</b>{f.reply}</p> : (
        <>
          <label className="label" htmlFor={`reply-${f.id}`}>{inquiry ? '답변' : f.kind === 'rights' ? '처리한 내용 (관리자만 봐요)' : f.user_id ? '손님에게 남길 말 (선택)' : '처리한 내용 (선택)'}</label>
          <textarea id={`reply-${f.id}`} className="textarea" rows={3} maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} />
          {HINTS[f.kind] && <p className="tool-hint">{HINTS[f.kind]}</p>}
          <div className="admin-actions">
            {!inquiry && <Button variant="ghost" block disabled={busy} onClick={() => close('rejected')}>반영하지 않음</Button>}
            <Button block disabled={busy || (inquiry && !reply.trim())} onClick={() => close('done')}>{busy ? '처리 중…' : inquiry ? '답변 보내기' : '처리 완료'}</Button>
          </div>
        </>
      )}
    </article>
  )
}

export default function AdminFeedback() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(true)
  const { data, isError, error, isFetching, dataUpdatedAt, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['admin', 'feedback', open],
    queryFn: ({ pageParam }) => AdminApi.getFeedback({ open, before: pageParam }),
    initialPageParam: null,
    getNextPageParam: (last) => (last.length === PAGE ? last.at(-1).id : undefined),
    staleTime: 0,
  })
  const items = data?.pages.flat()
  return (
    <>
      <AdminPageHead title="신고 · 문의" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        <div className="usage-bar-top">
          <div className="usage-seg" role="group" aria-label="상태">
            <button aria-pressed={open} onClick={() => setOpen(true)}>처리할 것</button>
            <button aria-pressed={!open} onClick={() => setOpen(false)}>처리한 것</button>
          </div>
        </div>
        {isError && !data ? (
          <EmptyState title="신고와 문의를 불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !items ? <div className="ow-loading">불러오는 중…</div> : !items.length ? (
          <EmptyState title={open ? '처리할 신고와 문의가 없어요' : '처리한 기록이 없어요'} description="손님이 식당 상세나 마이페이지에서 보내면 여기에 나와요." />
        ) : (
          <div className="tool-items">
            {items.map((f) => <Item key={f.id} item={f} onDone={() => queryClient.invalidateQueries({ queryKey: ['admin'] })} />)}
          </div>
        )}
        {hasNextPage && <Button variant="ghost" block disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{isFetchingNextPage ? '불러오는 중…' : '더 보기'}</Button>}
      </main>
    </>
  )
}
