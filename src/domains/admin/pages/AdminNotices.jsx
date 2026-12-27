// 공지 · 기능: 홈과 사장님 라운지에 공지를 띄우고, 문제가 있는 기능을 잠시 끈다
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'react-router-dom'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import AdminModal from '../components/AdminModal'
import AdminPageHead from '../components/AdminPageHead'
import { Card } from '../components/UsageParts'
import { AdminApi } from '../api/admin.api'
import { SWITCHES } from '../lib/toolNames'
import { timeLabel } from '../lib/usageFormat'
import './usage.css'
import './status.css'
import './tools.css'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

const MAX = 200
/** datetime-local 칸에 넣는 이 기기의 시각 */
const localTime = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16)

function NoticeForm({ onDone }) {
  const toast = useToast()
  const { state } = useLocation()
  const [body, setBody] = useState(state?.notice ?? '') // 문제 예측에서 오면 초안이 채워져 있다
  const [tone, setTone] = useState('info')
  const [starts, setStarts] = useState('')
  const [ends, setEnds] = useState(() => localTime(Date.now() + 86_400_000))
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await AdminApi.addNotice({ body, tone, startsAt: starts ? new Date(starts).toISOString() : null, endsAt: new Date(ends).toISOString() })
      toast.success('공지를 올렸습니다. 손님과 사장님 화면에는 5분 안에 나와요.')
      setBody('')
      await onDone()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="tool-form" onSubmit={submit}>
      <div>
        <label className="label" htmlFor="n-body">공지 내용</label>
        <textarea id="n-body" className="textarea" rows={3} required maxLength={MAX} value={body} onChange={(e) => setBody(e.target.value)} placeholder="예) 오늘 밤 11시부터 30분 동안 점검합니다." aria-describedby="n-count" />
        <small id="n-count" className="tool-hint">{body.length} / {MAX}자 · 짧을수록 잘 읽혀요</small>
      </div>
      <div>
        <p className="label">종류</p>
        <div className="tool-picks" role="group" aria-label="종류">
          {[['info', '알림'], ['warn', '중요']].map(([key, name]) => <button key={key} type="button" className={`chip ${tone === key ? 'on' : ''}`} aria-pressed={tone === key} onClick={() => setTone(key)}>{name}</button>)}
        </div>
      </div>
      <div className="tool-grid">
        <div><label className="label" htmlFor="n-start">시작 (비우면 지금부터)</label><input id="n-start" className="input" type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} /></div>
        <div><label className="label" htmlFor="n-end">끝</label><input id="n-end" className="input" type="datetime-local" required value={ends} onChange={(e) => setEnds(e.target.value)} /></div>
      </div>
      {body.trim() && (
        <div><p className="label">이렇게 보여요</p><div className={`notice-bar ${tone}`}><Icon name={tone === 'warn' ? 'alert' : 'megaphone'} size={20} /><p>{body}</p></div></div>
      )}
      <Button type="submit" block disabled={busy || !body.trim()}>{busy ? '올리는 중…' : '공지 올리기'}</Button>
    </form>
  )
}

function Notices({ notices, onDone }) {
  const confirm = useConfirm()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const end = async (id) => {
    if (!(await confirm('이 공지를 내릴까요?', { confirmLabel: '내리기' }))) return
    setBusy(true)
    try {
      await AdminApi.endNotice(id)
      toast.success('공지를 내렸습니다.')
      await onDone()
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (!notices.length) return <p className="usage-none">아직 올린 공지가 없어요.</p>
  return (
    <ul className="status-list">
      {notices.map((n) => {
        const ended = Date.parse(n.ends_at) <= Date.now()
        const waiting = Date.parse(n.starts_at) > Date.now()
        return (
          <li key={n.id}>
            <div>
              <span className={`status-tone ${ended ? 'none' : waiting ? 'warn' : 'good'}`}>{ended ? '끝남' : waiting ? '예약됨' : '보이는 중'}</span>
              {!ended && <Button size="sm" variant="ghost" disabled={busy} onClick={() => end(n.id)}>내리기</Button>}
            </div>
            <p className="tool-body">{n.body}</p>
            <small>{timeLabel(n.starts_at)} ~ {timeLabel(n.ends_at)}</small>
          </li>
        )
      })}
    </ul>
  )
}

function Switches({ switches, onDone }) {
  const toast = useToast()
  const [closing, setClosing] = useState(null) // 끄려는 기능 [key, 이름]
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const apply = async (key, name, enabled) => {
    setBusy(true)
    try {
      await AdminApi.setSwitch(key, enabled, enabled ? '' : message)
      toast.success(`${name} 기능을 ${enabled ? '켰습니다' : '껐습니다'}.`)
      setClosing(null)
      await onDone()
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="tool-switches">
        {SWITCHES.filter(([key]) => switches.some((s) => s.name === key)).map(([key, name, desc]) => {
          const { enabled, message: shown } = switches.find((s) => s.name === key)
          return (
            <button key={key} type="button" className="legal-switch" role="switch" aria-checked={enabled} disabled={busy}
              onClick={() => { if (enabled) { setMessage(''); setClosing([key, name]) } else apply(key, name, true) }}>
              <span>{name} <em>{enabled ? '켜짐' : '꺼짐'}</em><small>{desc}</small>{!enabled && shown && <small>손님에게 보이는 말: {shown}</small>}</span><i aria-hidden="true" />
            </button>
          )
        })}
      </div>
      {closing && (
        <AdminModal title={`${closing[1]} 끄기`} onClose={() => setClosing(null)}>
          <div className="admin-reject tool-form">
            <p>새로 들어오는 요청은 바로 막히고, 열려 있는 화면에는 5분 안에 안내가 나와요. 언제든 다시 켤 수 있어요.</p>
            <div>
              <label className="label" htmlFor="s-msg">손님에게 보일 말 (선택)</label>
              <input id="s-msg" className="input" maxLength={100} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="비우면 기본 안내가 나와요" />
            </div>
            <div className="admin-actions">
              <Button variant="ghost" block disabled={busy} onClick={() => setClosing(null)}>취소</Button>
              <Button variant="danger" block disabled={busy} onClick={() => apply(closing[0], closing[1], false)}>끄기</Button>
            </div>
          </div>
        </AdminModal>
      )}
    </>
  )
}

export default function AdminNotices() {
  const queryClient = useQueryClient()
  const { data, isError, error, isFetching, dataUpdatedAt, refetch } = useQuery({ queryKey: ['admin', 'notices'], queryFn: AdminApi.getNotices, staleTime: 0 })
  const reload = () => Promise.all([['admin'], ['app-state']].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
  return (
    <>
      <AdminPageHead title="공지 · 기능" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        {isError && !data ? (
          <EmptyState title="공지와 기능을 불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !data ? <div className="ow-loading">불러오는 중…</div> : (
          <div className="usage-body">
            <Card title="공지 올리기" sub="홈과 사장님 라운지 위쪽에 나와요"><NoticeForm onDone={reload} /></Card>
            <div className="usage-col">
              <Card title="기능 켜고 끄기" sub="문제가 생기면 그 기능만 잠시 끄세요"><Switches switches={data.switches ?? []} onDone={reload} /></Card>
              <Card title="올린 공지" sub="최근 20개"><Notices notices={data.notices} onDone={reload} /></Card>
            </div>
          </div>
        )}
      </main>
    </>
  )
}
