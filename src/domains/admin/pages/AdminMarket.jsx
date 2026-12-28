// 가게 물건 거래: 신고 처리, 글 가리기와 지우기, 사장님 이용 제한, 게시판 열고 닫기
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { useToast } from '@/shared/ui/ToastProvider'
import { CATEGORIES, KINDS, priceText, REASONS } from '@/domains/owner/lib/market'
import { usePhotos } from '@/domains/owner/hooks/useMarket'
import { dayText } from '@/shared/utils/day'
import AdminPageHead from '../components/AdminPageHead'
import { Card } from '../components/UsageParts'
import { AdminApi } from '../api/admin.api'
import './usage.css'
import './status.css'
import './tools.css'
import '@/domains/owner/pages/market.css'

const koreaDay = (at) => dayText(new Date(Date.parse(at) + 9 * 3600_000).toISOString().slice(0, 10))
const ACTS = { keep: '그대로 두기', hide: '30일 가리기', show: '다시 보이기', remove: '지우기' }

function Item({ post, reports, onDone }) {
  const confirm = useConfirm()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const urls = usePhotos(post.photos)
  const open = post.status === 'open'
  const acts = [reports.length && 'keep', open && (post.hidden_until ? 'show' : 'hide'), post.status !== 'removed' && 'remove'].filter(Boolean)
  const run = async (work, message) => {
    setBusy(true)
    try {
      await work()
      toast.success(message)
      setReason('')
    } catch (e) {
      toast.error(e.message)
    }
    await onDone()
    setBusy(false)
  }
  const act = async (key) => {
    if (key === 'remove' && !(await confirm(`‘${post.title}’ 글을 지울까요?\n\n다시 보이게 할 수 없어요. 두 사장님에게 이유를 알려요.`, { danger: true, confirmLabel: '지우기' }))) return
    await run(() => AdminApi.actMarket(post.id, key, reason.trim()), '처리하고 이유를 알렸습니다.')
  }
  const ban = async (days, name) => {
    if (await confirm(`${post.store ?? '이 사장님'}의 가게 물건 거래를 ${name} 멈출까요?\n\n올린 글도 보이지 않아요. 라운지의 다른 기능은 쓸 수 있어요.`, { danger: true, confirmLabel: '멈추기' })) {
      await run(() => AdminApi.banMarket(post.id, days, reason.trim()), '이용을 제한하고 이유를 알렸습니다.')
    }
  }
  const wrote = reason.trim().length >= 2
  return (
    <article className="usage-card tool-item">
      <div className="tool-item-head">
        <strong>{post.title}</strong>
        {reports.length > 0 && <span className="status-tone bad">신고 {reports.length}건</span>}
        {post.hidden_until && <span className="status-tone warn">{koreaDay(post.hidden_until)}까지 가림</span>}
        {!open && <span className="status-tone">{{ done: '거래 완료', deleted: '사장님이 지움', removed: '관리자가 지움' }[post.status]}</span>}
      </div>
      <small>{[KINDS[post.kind], CATEGORIES[post.category], priceText(post), post.store, post.place, koreaDay(post.at)].filter(Boolean).join(' · ')}</small>
      <p>{post.state}{post.faults && ` / 고장: ${post.faults}`}</p>
      {(post.electric || post.gas) && <p>{[post.electric && '전기', post.gas].filter(Boolean).join(', ')} · 표시 번호: {post.mark ?? '없음'}</p>}
      {post.photos.length > 0 && <div className="mk-photos">{post.photos.map((path, i) => urls[path] && <img key={path} src={urls[path]} alt={`${post.title} 사진 ${i + 1}`} />)}</div>}
      {reports.length > 0 && <ul className="tool-quotes">{reports.map((r) => <li key={r.id}><span><q>{r.note}</q><small>{REASONS[r.reason]} · {koreaDay(r.at)}</small></span></li>)}</ul>}
      <label className="label" htmlFor={`why-${post.id}`}>이유 (두 사장님에게 그대로 보여요)</label>
      <input id={`why-${post.id}`} className="input" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="admin-actions">
        {acts.map((key) => <Button key={key} size="sm" variant={key === 'remove' ? 'danger-ghost' : 'ghost'} disabled={busy || !wrote} onClick={() => act(key)}>{ACTS[key]}</Button>)}
      </div>
      <div className="admin-actions">
        {post.ban ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => AdminApi.banMarket(post.id, 0, ''), '제한을 풀었습니다.')}>이용 제한 풀기{post.ban.until && ` (${koreaDay(post.ban.until)}까지)`}</Button>
          : [[7, '7일'], [30, '30일'], [null, '계속']].map(([days, name]) => <Button key={name} size="sm" variant="ghost" disabled={busy || !wrote} onClick={() => ban(days, name)}>사장님 {name} 제한</Button>)}
      </div>
    </article>
  )
}

export default function AdminMarket() {
  const confirm = useConfirm()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { data, isError, error, isFetching, dataUpdatedAt, refetch } = useQuery({ queryKey: ['admin', 'market'], queryFn: AdminApi.getMarket, staleTime: 0 })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'market'] })
  const toggle = async () => {
    const open = !data.open
    if (!(await confirm(open ? '승인된 모든 사장님에게 게시판을 열까요?\n\n이용 규칙과 처리방침을 확정하고, 신고를 볼 사람을 정한 뒤에 열어 주세요.' : '게시판을 닫을까요?\n\n사장님이 글을 보거나 올릴 수 없어요. 완전히 닫을 때는 30일 전에 알려야 해요.', { danger: !open, confirmLabel: open ? '열기' : '닫기' }))) return
    try {
      await AdminApi.openMarket(open)
      toast.success(open ? '게시판을 열었습니다.' : '게시판을 닫았습니다.')
    } catch (e) {
      toast.error(e.message)
    }
    refresh()
  }
  const reported = new Set(data?.reports.map((r) => r.post))
  const lost = data?.reports.filter((r) => !data.posts.some((p) => p.id === r.post)) ?? []
  return (
    <>
      <AdminPageHead title="가게 물건 거래" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        {isError && !data ? <EmptyState title="불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
          : !data ? <div className="ow-loading">불러오는 중…</div> : (
            <>
              <Card title={data.open ? '게시판이 열려 있어요' : '게시판이 닫혀 있어요'} sub="신고는 3영업일 안에 진행 상황을, 10영업일 안에 결과를 알려야 해요" wide>
                <div className="admin-actions"><Button variant="ghost" onClick={toggle}>{data.open ? '게시판 닫기' : '게시판 열기'}</Button></div>
              </Card>
              {data.posts.length ? (
                <div className="tool-items">
                  {[...data.posts].sort((a, b) => reported.has(b.id) - reported.has(a.id)).map((p) => <Item key={p.id} post={p} reports={data.reports.filter((r) => r.post === p.id)} onDone={refresh} />)}
                </div>
              ) : <EmptyState title="올라온 글이 없어요" />}
              {lost.length > 0 && <p className="tool-hint">목록에 없는 글의 신고가 {lost.length}건 있어요.</p>}
            </>
          )}
      </main>
    </>
  )
}
