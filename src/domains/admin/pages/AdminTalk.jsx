// 사장님 이야기: 확인할 글과 신고 처리, 사장님 이용 제한, 운영자 읽을거리, 게시판 열고 닫기
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { useToast } from '@/shared/ui/ToastProvider'
import { HOLDS, REASONS, TOPICS } from '@/domains/owner/lib/talk'
import { dayText } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import AdminPageHead from '../components/AdminPageHead'
import { Card } from '../components/UsageParts'
import { AdminApi } from '../api/admin.api'
import './usage.css'
import './status.css'
import './tools.css'

const koreaDay = (at) => dayText(new Date(Date.parse(at) + 9 * 3600_000).toISOString().slice(0, 10))
const ACTS = { show: '보이기', hide: '30일 가리기', remove: '지우기', keep: '그대로 두기' }
const Quotes = ({ reports }) => reports.length > 0 && (
  <ul className="tool-quotes">{reports.map((r) => <li key={r.id}><span>{r.note ? <><q>{r.note}</q><small>{REASONS[r.reason]} · {koreaDay(r.at)}</small></> : <>{REASONS[r.reason]}<small>{koreaDay(r.at)}</small></>}</span></li>)}</ul>
)

/** 이유 칸과 단추. target은 글이나 신고의 번호. first: 올리기 전 확인이라 이유 없이 보이게 할 수 있다 */
function Acts({ target, title, name, acts, ban, canBan, first, onDone, onEdit }) {
  const confirm = useConfirm()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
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
    if (key === 'remove' && !(await confirm(`‘${title}’을(를) 지울까요?\n\n글쓴이와 신고한 분에게 이유를 알려요. 잘못 지웠으면 다시 보이게 할 수 있어요.`, { danger: true, confirmLabel: '지우기' }))) return
    await run(() => AdminApi.actTalk(target, key, reason.trim() || '운영자가 확인했어요.'), '처리하고 이유를 알렸습니다.')
  }
  const stop = async (days, label) => {
    if (await confirm(`${name ?? '이 사장님'}의 글쓰기를 ${label} 멈출까요?\n\n글을 읽는 것과 라운지의 다른 기능은 쓸 수 있어요.`, { danger: true, confirmLabel: '멈추기' })) {
      await run(() => AdminApi.banTalk(target, days, reason.trim()), '이용을 제한하고 이유를 알렸습니다.')
    }
  }
  const wrote = reason.trim().length >= 2
  return (
    <>
      <label className="label" htmlFor={`why-${target}`}>이유 (글쓴이와 신고한 분에게 그대로 보여요)</label>
      <input id={`why-${target}`} className="input" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
      {(acts.length > 0 || onEdit) && (
        <div className="admin-actions">
          {acts.map((key) => <Button key={key} size="sm" variant={key === 'remove' ? 'danger-ghost' : 'ghost'} disabled={busy || !(wrote || (first && key === 'show' && !reason.trim()))} onClick={() => act(key)}>{ACTS[key]}</Button>)}
          {onEdit && <Button size="sm" variant="ghost" onClick={onEdit}>고치기</Button>}
        </div>
      )}
      {canBan && (
        <div className="admin-actions">
          {ban ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => AdminApi.banTalk(target, 0, ''), '제한을 풀었습니다.')}>이용 제한 풀기{ban.until && ` (${koreaDay(ban.until)}까지)`}</Button>
            : [[7, '7일'], [30, '30일'], [null, '계속']].map(([days, label]) => <Button key={label} size="sm" variant="ghost" disabled={busy || !wrote} onClick={() => stop(days, label)}>사장님 {label} 제한</Button>)}
        </div>
      )}
    </>
  )
}

function Item({ post, reports, onDone, onEdit }) {
  const title = post.title ?? `댓글: ${post.body.slice(0, 30)}`
  const seen = post.status === 'open' && !post.hidden_until
  const acts = [!seen && 'show', seen && 'hide', post.status !== 'removed' && 'remove', (reports.length > 0 || post.appeal) && 'keep'].filter(Boolean)
  return (
    <article className="usage-card tool-item">
      <div className="tool-item-head">
        <strong>{title}</strong>
        {post.status === 'held' && <span className="status-tone warn">올리기 전 확인</span>}
        {reports.length > 0 && <span className="status-tone bad">신고 {reports.length}건</span>}
        {post.appeal && <span className="status-tone warn">글쓴이 의견</span>}
        {post.hidden_until && <span className="status-tone warn">{koreaDay(post.hidden_until)}까지 가림</span>}
        {post.status === 'removed' && <span className="status-tone">운영자가 지움</span>}
      </div>
      <small>{[post.official ? '운영자 읽을거리' : post.name, post.store, TOPICS[post.topic], koreaDay(post.at)].filter(Boolean).join(' · ')}</small>
      <p style={{ whiteSpace: 'pre-line' }}>{post.body}</p>
      {post.status === 'held' && <p>{post.hold && <strong>{HOLDS[post.hold]?.[0] ?? '확인할 말이 있어요'}. </strong>}아직 다른 사장님에게 보이지 않아요. 규칙에 맞는지 애매하면 보이지 말아 주세요.</p>}
      {post.reason && <p>전에 적은 이유: {post.reason}</p>}
      {post.appeal && <p><strong>글쓴이 의견:</strong> {post.appeal}</p>}
      <Quotes reports={reports} />
      <Acts target={post.id} title={title} name={post.name} acts={acts} ban={post.ban} canBan={!post.official} first={post.status === 'held'} onDone={onDone} onEdit={post.official ? onEdit : undefined} />
    </article>
  )
}

/** 운영자 읽을거리 쓰기와 고치기 */
function Writer({ post, onClose, onDone }) {
  const toast = useToast()
  const [id] = useState(() => post?.id ?? newId())
  const [form, setForm] = useState({ topic: post?.topic ?? 'save', title: post?.title ?? '', body: post?.body ?? '' })
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await AdminApi.saveTalk(id, form)
      toast.success('읽을거리를 올렸습니다.')
      await onDone()
      onClose()
    } catch (err) {
      toast.error(err.message)
      setBusy(false)
    }
  }
  return (
    <Card title={post ? '읽을거리 고치기' : '읽을거리 쓰기'} sub="‘운영자 읽을거리’라고 표시돼요. 출처가 있으면 내용 끝에 적어 주세요" wide>
      <form className="tool-form" onSubmit={submit}>
        <div className="tool-picks" role="group" aria-label="이야깃거리">
          {Object.entries(TOPICS).map(([key, name]) => <button key={key} type="button" className={`chip ${form.topic === key ? 'on' : ''}`} aria-pressed={form.topic === key} onClick={() => setForm((f) => ({ ...f, topic: key }))}>{name}</button>)}
        </div>
        <label><span className="label">제목</span><input className="input" maxLength={60} value={form.title} onChange={set('title')} /></label>
        <label><span className="label">내용</span><textarea className="input" style={{ minHeight: 220, padding: 12 }} maxLength={4000} value={form.body} onChange={set('body')} /></label>
        <div className="admin-actions">
          <Button type="button" variant="ghost" onClick={onClose}>닫기</Button>
          <Button type="submit" disabled={busy || form.title.trim().length < 2 || form.body.trim().length < 2}>올리기</Button>
        </div>
      </form>
    </Card>
  )
}

export default function AdminTalk() {
  const confirm = useConfirm()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [writing, setWriting] = useState(null) // 'new'거나 고칠 글
  const [all, setAll] = useState(false)
  const { data, isError, error, isFetching, dataUpdatedAt, refetch } = useQuery({ queryKey: ['admin', 'talk'], queryFn: AdminApi.getTalk, staleTime: 0 })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'talk'] })
  const toggle = async () => {
    const open = !data.open
    if (!(await confirm(open ? '승인된 모든 사장님에게 게시판을 열까요?\n\n이용 규칙과 처리방침을 확정하고, 신고를 볼 사람을 정한 뒤에 열어 주세요.' : '게시판을 닫을까요?\n\n사장님이 글을 보거나 쓸 수 없어요. 완전히 끝낼 때는 30일 전에 알려야 해요.', { danger: !open, confirmLabel: open ? '열기' : '닫기' }))) return
    try {
      await AdminApi.openTalk(open)
      toast.success(open ? '게시판을 열었습니다.' : '게시판을 닫았습니다.')
    } catch (e) {
      toast.error(e.message)
    }
    refresh()
  }
  const toggleCheck = async () => {
    const on = !data.check_all
    if (!on && !(await confirm('먼저 확인하기를 끌까요?\n\n새 글과 댓글이 바로 보이고, 자동 확인에 걸린 것만 기다려요. 자동 확인은 많은 말을 놓쳐요.', { danger: true, confirmLabel: '끄기' }))) return
    try {
      await AdminApi.checkTalk(on)
      toast.success(on ? '이제 모든 글을 먼저 확인합니다.' : '먼저 확인하기를 껐습니다.')
    } catch (e) {
      toast.error(e.message)
    }
    refresh()
  }
  const reportsOf = (id) => data.reports.filter((r) => r.post === id)
  const isTodo = (p) => p.status === 'held' || Boolean(p.appeal) || reportsOf(p.id).length > 0
  const todo = data?.posts.filter(isTodo) ?? []
  const shown = all ? data?.posts ?? [] : todo
  const gone = data?.reports.filter((r) => !r.post) ?? []
  return (
    <>
      <AdminPageHead title="사장님 이야기" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        {isError && !data ? <EmptyState title="불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
          : !data ? <div className="ow-loading">불러오는 중…</div> : (
            <>
              <Card title={data.open ? '게시판이 열려 있어요' : '게시판이 닫혀 있어요'} sub="권리 침해 신고는 지체 없이 확인해야 해요. 개인정보 신고는 저절로 먼저 가려요" wide>
                <div className="admin-actions">
                  <Button variant="ghost" onClick={toggle}>{data.open ? '게시판 닫기' : '게시판 열기'}</Button>
                  <Button variant="ghost" onClick={() => setWriting('new')}>읽을거리 쓰기</Button>
                </div>
              </Card>
              {data.check_all != null && (
                <Card title={data.check_all ? '모든 글을 먼저 확인해요' : '자동 확인에 걸린 글만 먼저 확인해요'} sub={data.check_all ? '글과 댓글은 운영자가 ‘보이기’를 눌러야 다른 사장님에게 보여요' : '나머지 글과 댓글은 올리면 바로 보여요'} wide>
                  <div className="admin-actions"><Button variant="ghost" onClick={toggleCheck}>{data.check_all ? '먼저 확인하기 끄기' : '모든 글 먼저 확인하기'}</Button></div>
                </Card>
              )}
              {writing && <Writer key={writing.id ?? 'new'} post={writing === 'new' ? null : writing} onClose={() => setWriting(null)} onDone={refresh} />}
              <div className="tool-picks tool-filters" role="group" aria-label="보고 싶은 글">
                {[[false, `확인할 것 ${todo.length}`], [true, '최근 글 모두']].map(([key, name]) => <button key={name} type="button" className={`chip ${all === key ? 'on' : ''}`} aria-pressed={all === key} onClick={() => setAll(key)}>{name}</button>)}
              </div>
              {shown.length ? (
                <div className="tool-items">
                  {shown.map((p) => <Item key={p.id} post={p} reports={reportsOf(p.id)} onDone={refresh} onEdit={() => { setWriting(p); window.scrollTo(0, 0) }} />)}
                </div>
              ) : <EmptyState title={all ? '올라온 글이 없어요' : '확인할 것이 없어요'} />}
              {gone.length > 0 && (
                <Card title="글쓴이가 지운 신고 글" sub="최근 30일. 신고한 때의 글이에요" wide>
                  <div className="tool-items">
                    {gone.map((r) => (
                      <article key={r.id} className="usage-card tool-item">
                        <p style={{ whiteSpace: 'pre-line' }}>{r.copy}</p>
                        <small>{[r.name, REASONS[r.reason], koreaDay(r.at)].filter(Boolean).join(' · ')}</small>
                        {r.can_ban && <Acts target={r.id} name={r.name} acts={[]} canBan onDone={refresh} />}
                      </article>
                    ))}
                  </div>
                </Card>
              )}
            </>
          )}
      </main>
    </>
  )
}
