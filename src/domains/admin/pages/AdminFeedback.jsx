// 신고 · 문의: 손님이 보낸 것을 확인하고 답한다
import { useState } from 'react'
import { useDebounce } from '@/shared/hooks/useDebounce'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { isPhone } from '@/core/security/validators'
import { formatPhoneNumber } from '@/core/utils/formatters'
import { isPhoneReport, KIND_NAMES, newPhoneIn, reasonName, STATUS_NAMES } from '@/domains/support/lib/feedback'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import AdminPageHead from '../components/AdminPageHead'
import ClosedEvidence from '../components/ClosedEvidence'
import MenuTips from '../components/MenuTips'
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

/** 전화번호 신고: 가려 둔 번호를 되돌리거나, 비워 두거나, 새 번호로 고친다 */
function PhoneChoice({ item: f, busy, onSettle }) {
  const old = f.hidden_phone ?? f.store_phone
  const [phone, setPhone] = useState(() => (f.reason === 'phone_off' ? '' : newPhoneIn(f.body, old)))
  const usable = Boolean(phone) && isPhone(phone) && phone !== old
  return (
    <div className="tool-phone">
      <p>
        {f.hidden_phone ? <>신고를 받고 <b>{f.hidden_phone}</b> 번호를 가려 두었어요.</>
          : f.store_phone ? <>지금 <b>{f.store_phone}</b> 번호가 손님에게 보여요.</> : '이 식당은 지금 번호가 비어 있어요.'}
        {f.hidden_phone && f.store_phone && <> 그 뒤에 <b>{f.store_phone}</b> 번호가 새로 들어갔어요.</>}
      </p>
      <p className="tool-hint">
        {f.reason === 'phone_off' ? '사장님이 맞는지 전화로 확인하세요. 사장님의 부탁이면 번호를 비워 두세요.' : '가게에 전화해 확인하세요. 맞는 번호를 모르면 비워 두는 편이 안전해요.'}
      </p>
      <div className="admin-actions">
        {old && <Button variant="ghost" block disabled={busy} onClick={() => onSettle(old)}>{f.hidden_phone ? '번호 되돌리기' : '지금 번호가 맞아요'}</Button>}
        <Button variant={usable ? 'ghost' : 'primary'} block disabled={busy} onClick={() => onSettle(null)}>번호 비워 두기</Button>
      </div>
      <label className="label" htmlFor={`phone-${f.id}`}>새 번호</label>
      <div className="tool-phone-new">
        <input id={`phone-${f.id}`} className="input" type="tel" inputMode="tel" autoComplete="off" maxLength={14} placeholder="064-123-4567"
          value={phone} onChange={(e) => setPhone(formatPhoneNumber(e.target.value))} />
        <Button disabled={busy || !usable} onClick={() => onSettle(phone)}>이 번호로 고치기</Button>
      </div>
      {phone.startsWith('010') && <p className="tool-hint">개인 휴대폰 번호는 사장님이 직접 부탁했을 때만 넣으세요.</p>}
    </div>
  )
}

function Item({ item: f, onDone, onStore }) {
  const toast = useToast()
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const inquiry = f.kind === 'inquiry'
  const open = f.status === 'open'

  const close = async (send) => {
    setBusy(true)
    try {
      await send()
      let told = true
      // 답변은 손님이 앱에서 본다. 알림에는 내용을 싣지 않는다
      if (f.user_id && (inquiry || reply.trim())) {
        told = await AdminApi.notify(f.user_id, { title: inquiry ? '문의에 답변이 왔어요' : '신고를 처리했어요', body: '신고 · 문의에서 확인해 주세요.', deeplink: '/help' })
      }
      if (told) toast.success(inquiry ? '답변을 보냈습니다.' : '처리했습니다.')
      else toast.error('처리했지만 알림은 보내지 못했습니다. 손님은 신고 · 문의 화면에서 볼 수 있어요.')
      await onDone()
    } catch (e) {
      toast.error(e.message)
      setBusy(false)
      onDone() // 다른 관리자가 먼저 처리했을 수 있다
    }
  }

  const closeAs = (status) => close(() => AdminApi.closeFeedback(f.id, status, reply))
  const settlePhone = (phone) => close(() => AdminApi.settlePhone(f.id, f.store_phone, phone, reply))

  return (
    <article className="usage-card tool-item">
      <div className="tool-item-head">
        <span className="status-kind">{KIND_NAMES[f.kind]}</span>
        <strong>{reasonName(f.kind, f.reason)}</strong>
        {!open && <span className={`status-tone ${f.status === 'done' ? 'good' : 'none'}`}>{STATUS_NAMES[f.status]}</span>}
      </div>
      {f.store_name && <p><Link to={`/admin/places/${f.restaurant_id}`}>{f.store_name}</Link>{f.is_closed && ' (숨긴 식당)'}
        {onStore && f.same_store > 1 && <button type="button" className="tool-link tool-same" onClick={() => onStore({ id: f.restaurant_id, name: f.store_name })}>이 식당 {f.same_store}건 모아 보기</button>}</p>}
      {f.body && <p className="tool-body">{f.body}</p>}
      {f.contact && <p className="tool-contact">연락처: {f.contact}</p>}
      <small>{timeLabel(f.created_at)} · {f.nickname ?? (f.kind === 'rights' ? '연락처로 답하기' : '비회원')}</small>
      {!open ? f.reply && <p className="tool-reply"><b>{f.kind === 'rights' ? '메모' : '답변'}</b>{f.reply}</p> : (
        <>
          <label className="label" htmlFor={`reply-${f.id}`}>{inquiry ? '답변' : f.kind === 'rights' ? '처리한 내용 (관리자만 봐요)' : f.user_id ? '손님에게 남길 말 (선택)' : '처리한 내용 (선택)'}</label>
          <textarea id={`reply-${f.id}`} className="textarea" rows={3} maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} />
          {isPhoneReport(f) ? <PhoneChoice item={f} busy={busy} onSettle={settlePhone} /> : (
            <>
              {f.kind === 'report' && f.reason === 'closed' && f.restaurant_id && <ClosedEvidence id={f.id} />}
              {HINTS[f.kind] && <p className="tool-hint">{HINTS[f.kind]}</p>}
              <div className="admin-actions">
                {!inquiry && <Button variant="ghost" block disabled={busy} onClick={() => closeAs('rejected')}>반영하지 않음</Button>}
                <Button block disabled={busy || (inquiry && !reply.trim())} onClick={() => closeAs('done')}>{busy ? '처리 중…' : inquiry ? '답변 보내기' : '처리 완료'}</Button>
              </div>
            </>
          )}
        </>
      )}
    </article>
  )
}

export default function AdminFeedback() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(true)
  const [kind, setKind] = useState(null)
  const [text, setText] = useState('')
  const query = useDebounce(text.trim(), 400)
  const [store, setStore] = useState(null)
  const narrowed = Boolean(kind || query || store)
  const { data, isError, error, isFetching, dataUpdatedAt, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['admin', 'feedback', open, kind, query, store?.id ?? null],
    queryFn: ({ pageParam }) => AdminApi.getFeedback({ open, before: pageParam, kind, query, store: store?.id ?? null }),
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
        <div className="tool-search">
          <Icon name="search" size={20} />
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={50} enterKeyHint="search"
            placeholder="식당 이름, 내용, 보낸 사람" aria-label="신고와 문의 찾기" />
        </div>
        <div className="scroll-x tool-filters" role="group" aria-label="종류">
          {[[null, '전체'], ...Object.entries(KIND_NAMES)].map(([key, name]) => (
            <button key={name} type="button" className={`chip ${kind === key ? 'on' : ''}`} aria-pressed={kind === key} onClick={() => setKind(key)}>{name}</button>
          ))}
          {store && <button type="button" className="chip on" onClick={() => setStore(null)}>{store.name}만 보는 중 · 해제</button>}
        </div>
        {isError && !data ? (
          <EmptyState title="신고와 문의를 불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !items ? <div className="ow-loading">불러오는 중…</div> : !items.length ? (
          <EmptyState title={narrowed ? '맞는 신고와 문의가 없어요' : open ? '처리할 신고와 문의가 없어요' : '처리한 기록이 없어요'}
            description={narrowed ? '다른 말로 찾거나 조건을 바꿔 보세요.' : '손님이 식당 상세나 마이페이지에서 보내면 여기에 나와요.'} />
        ) : (
          <div className="tool-items">
            {items.map((f) => <Item key={f.id} item={f} onStore={store ? null : setStore} onDone={() => queryClient.invalidateQueries({ queryKey: ['admin'] })} />)}
          </div>
        )}
        {hasNextPage && <Button variant="ghost" block disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{isFetchingNextPage ? '불러오는 중…' : '더 보기'}</Button>}
        <MenuTips />
      </main>
    </>
  )
}
