// 식당 하나: 정보 고치기, 숨기기와 다시 보이기, 작업 기록
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import AddressSearchModal from '@/domains/owner/components/AddressSearchModal'
import { reasonName } from '@/domains/support/lib/feedback'
import { CERT_OPTIONS } from '@/shared/constants/cert'
import { AVOID_TAG_OPTIONS, BIZ_TYPE } from '@/shared/constants/tag'
import Button from '@/shared/ui/Button'
import { useNewsPhotos } from '@/domains/feed/hooks/useFeed'
import '@/domains/feed/components/feed.css'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { parseCerts } from '@/shared/utils/certs'
import AdminModal from '../components/AdminModal'
import MenuTips from '../components/MenuTips'
import LogList from '../components/LogList'
import StoreState from '../components/StoreState'
import { Card } from '../components/UsageParts'
import { eventLine } from '@/shared/utils/storeEvent'
import { AdminApi } from '../api/admin.api'
import { timeLabel } from '../lib/usageFormat'
import '@/domains/owner/pages/owner.css'
import './usage.css'
import './status.css'
import './tools.css'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

const TEXTS = ['store_name', 'biz_type', 'phone', 'naver_url', 'closed_days', 'main_menu']
const PLACE = ['road_name', 'lot_num', 'region', 'si', 'emd', 'lat', 'lng']
const HIDE_REASONS = ['폐업', '휴업', '인증 만료', '정보 오류', '권리 침해 신고', '기타']
const saveCert = (label) => (label === '나트륨 줄이기 실천음식점' ? '나트륨줄이기' : label) // DB에 저장된 이름

const toForm = (s) => ({
  ...Object.fromEntries(TEXTS.map((k) => [k, s[k] ?? ''])),
  open_time: s.open_time?.slice(0, 5) ?? '',
  close_time: s.close_time?.slice(0, 5) ?? '',
  est_sodium_mg: s.est_sodium_mg == null ? '' : String(s.est_sodium_mg),
  avoid_tags: s.avoid_tags ?? [],
  certs: parseCerts(s.certs),
  ...Object.fromEntries(PLACE.map((k) => [k, s[k] ?? null])),
})

const toValue = {
  certs: (labels) => (labels.length ? `{${labels.map(saveCert).join(',')}}` : null),
  avoid_tags: (tags) => tags,
  est_sodium_mg: (v) => (v === '' ? null : Number(v)),
}

/** 화면에서 바꾼 칸만 골라 원래 값과 새 값을 만든다 */
function changesOf(store, form) {
  const first = toForm(store)
  const keys = Object.keys(form).filter((k) => JSON.stringify(form[k]) !== JSON.stringify(first[k]))
  const value = (k) => (toValue[k] ? toValue[k](form[k]) : typeof form[k] === 'string' ? form[k].trim() || null : form[k])
  return {
    keys,
    before: Object.fromEntries(keys.map((k) => [k, store[k] ?? null])),
    after: Object.fromEntries(keys.map((k) => [k, value(k)])),
  }
}

const Field = ({ id, label, children }) => <div><label className="label" htmlFor={id}>{label}</label>{children}</div>

function Picks({ label, options, value, onChange }) {
  const toggle = (o) => onChange(value.includes(o) ? value.filter((v) => v !== o) : options.filter((x) => x === o || value.includes(x)))
  return (
    <div>
      <p className="label">{label}</p>
      <div className="tool-picks" role="group" aria-label={label}>
        {options.map((o) => <button key={o} type="button" className={`chip ${value.includes(o) ? 'on' : ''}`} aria-pressed={value.includes(o)} onClick={() => toggle(o)}>{o}</button>)}
      </div>
    </div>
  )
}

function EditForm({ store, owned, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState(() => toForm(store))
  const [note, setNote] = useState('')
  const [address, setAddress] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const put = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const { keys, before, after } = changesOf(store, form)
  const types = BIZ_TYPE.slice(1)

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await AdminApi.editStore(store.id, before, after, note)
      toast.success('저장했습니다. 손님 화면에 바로 반영돼요.')
      await onSaved()
    } catch (err) {
      toast.error(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="tool-form" onSubmit={save}>
      {owned && <p className="status-tone warn"><Icon name="alert" size={16} />사장님이 직접 관리하는 가게예요. 바꾸기 전에 사장님께 먼저 알려 주세요.</p>}
      <div className="tool-grid">
        <Field id="p-name" label="가게 이름"><input id="p-name" className="input" required maxLength={60} value={form.store_name} onChange={set('store_name')} /></Field>
        <Field id="p-type" label="업종">
          <select id="p-type" className="select" value={form.biz_type} onChange={set('biz_type')}>
            <option value="">없음</option>
            {form.biz_type && !types.includes(form.biz_type) && <option>{form.biz_type}</option>}
            {types.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field id="p-phone" label="전화번호"><input id="p-phone" className="input" type="tel" value={form.phone} onChange={set('phone')} placeholder="064-123-4567" /></Field>
        <Field id="p-days" label="휴무일"><input id="p-days" className="input" maxLength={100} value={form.closed_days} onChange={set('closed_days')} placeholder="예) 매주 월요일" /></Field>
        <Field id="p-open" label="여는 시간"><input id="p-open" className="input" type="time" value={form.open_time} onChange={set('open_time')} /></Field>
        <Field id="p-close" label="닫는 시간"><input id="p-close" className="input" type="time" value={form.close_time} onChange={set('close_time')} /></Field>
        <Field id="p-menu" label="대표 메뉴"><input id="p-menu" className="input" maxLength={200} value={form.main_menu} onChange={set('main_menu')} /></Field>
        <Field id="p-na" label="나트륨 (mg, 추정으로 표시)"><input id="p-na" className="input" type="number" min="1" max="20000" step="any" value={form.est_sodium_mg} onChange={set('est_sodium_mg')} /></Field>
        <Field id="p-url" label="예약 주소"><input id="p-url" className="input" type="url" maxLength={300} value={form.naver_url} onChange={set('naver_url')} placeholder="https://" /></Field>
      </div>
      <Picks label="국가 인증 (증명서나 공공자료로 확인한 것만)" options={CERT_OPTIONS} value={form.certs} onChange={put('certs')} />
      <Picks label="피할 음식 표시" options={AVOID_TAG_OPTIONS} value={form.avoid_tags} onChange={put('avoid_tags')} />
      <div>
        <p className="label">주소와 지도 위치</p>
        <p className="tool-address">{form.road_name || '주소 없음'}{form.lat == null && ' (지도 위치 없음)'}</p>
        <Button type="button" size="sm" variant="ghost" onClick={() => setAddress(true)}><Icon name="map-pin" size={18} />주소 다시 찾기</Button>
      </div>
      <Field id="p-note" label="메모 (선택, 관리자만 봐요)"><input id="p-note" className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="예) 가게에 전화해서 확인함" /></Field>
      <div className="tool-save">
        <Button type="button" variant="ghost" disabled={!keys.length || busy} onClick={() => setForm(toForm(store))}>처음으로</Button>
        <Button type="submit" disabled={!keys.length || busy}>{busy ? '저장 중…' : '저장하기'}</Button>
      </div>
      {address && (
        <AddressSearchModal onClose={() => setAddress(false)}
          onComplete={(a) => setForm((f) => ({ ...f, road_name: a.road_name, lot_num: a.lot_num, si: a.si, emd: a.emd, region: `${a.si} ${a.emd}`, lat: a.lat, lng: a.lng }))} />
      )}
    </form>
  )
}

function HideModal({ store, onClose, onDone }) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const hide = async () => {
    setBusy(true)
    try {
      await AdminApi.showStore(store.id, false, [reason, note.trim()].filter(Boolean).join(': '))
      toast.success('손님 화면에서 숨겼습니다.')
      onClose()
      await onDone()
    } catch (e) {
      toast.error(e.message)
      setBusy(false)
    }
  }
  return (
    <AdminModal title="식당 숨기기" onClose={onClose}>
      <div className="admin-reject tool-form">
        <p><strong>{store.store_name}</strong> 식당이 지도와 목록에서 사라집니다. 정보는 지워지지 않고 언제든 다시 보이게 할 수 있어요.</p>
        <div className="tool-picks" role="group" aria-label="숨기는 까닭">
          {HIDE_REASONS.map((r) => <button key={r} type="button" className={`chip ${reason === r ? 'on' : ''}`} aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}
        </div>
        <Field id="h-note" label="메모 (선택)"><input id="h-note" className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="admin-actions">
          <Button variant="ghost" block disabled={busy} onClick={onClose}>취소</Button>
          <Button variant="danger" block disabled={busy || !reason} onClick={hide}>{busy ? '숨기는 중…' : '숨기기'}</Button>
        </div>
      </div>
    </AdminModal>
  )
}

/** 사장님이 올린 소식. 신고가 오거나 문제가 있는 소식만 손님 화면에서 숨긴다 */
function NewsCard({ storeId }) {
  const confirm = useConfirm()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const { data = [] } = useQuery({ queryKey: ['admin', 'news', storeId], queryFn: () => AdminApi.getStoreNews(storeId) })
  if (!data.length) return null
  const toggle = async (n) => {
    if (!n.hidden && !(await confirm('이 소식을 손님 화면에서 숨길까요?\n\n사장님 화면에는 숨겨졌다고 보여요.', { confirmLabel: '숨기기' }))) return
    setBusy(true)
    try {
      await AdminApi.hideNews(n.id, !n.hidden)
      toast.success(n.hidden ? '다시 보이게 했습니다.' : '소식을 숨겼습니다.')
      await Promise.all([['admin'], ['store-board']].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card title="사장님 소식" sub="최근 20개">
      <ul className="status-list">
        {data.map((n) => (
          <li key={n.id}>
            <div><strong>{n.hidden ? '숨김' : '보임'}</strong><small>{timeLabel(n.at)}</small></div>
            <p className="tool-body">{n.title && <strong>{n.title}<br /></strong>}{n.body}</p>
            {n.photos?.length > 0 && <NewsPhotos paths={n.photos} />}
            {n.why === 'report' && <p className="tool-body">사람이 찍힌 사진이라는 신고가 들어와 먼저 가렸어요. 괜찮으면 다시 보이게 해 주세요.</p>}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => toggle(n)}>{n.hidden ? '다시 보이게 하기' : '숨기기'}</Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function NewsPhotos({ paths }) {
  const urls = useNewsPhotos(paths)
  return <div className="fd-thumbs">{paths.filter((p) => urls[p]).map((p, i) => <a key={p} href={urls[p]} target="_blank" rel="noreferrer"><img src={urls[p]} alt={`소식 사진 ${i + 1}`} loading="lazy" /></a>)}</div>
}

/** 사장님이 올린 행사. 소식처럼 문제가 있는 것만 숨긴다 */
function EventsCard({ storeId }) {
  const confirm = useConfirm()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const { data = [] } = useQuery({ queryKey: ['admin', 'events', storeId], queryFn: () => AdminApi.getStoreEvents(storeId) })
  if (!data.length) return null
  const toggle = async (e) => {
    if (!e.hidden && !(await confirm('이 행사를 손님 화면에서 숨길까요?\n\n사장님 화면에는 숨겨졌다고 보여요.', { confirmLabel: '숨기기' }))) return
    setBusy(true)
    try {
      await AdminApi.hideEvent(e.id, !e.hidden)
      toast.success(e.hidden ? '다시 보이게 했습니다.' : '행사를 숨겼습니다.')
      await Promise.all([['admin'], ['store-board']].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card title="사장님 행사" sub="최근 20개">
      <ul className="status-list">
        {data.map((e) => (
          <li key={e.id}>
            <div><strong>{e.hidden ? '숨김' : '보임'}</strong><small>{timeLabel(e.at)}</small></div>
            <p className="tool-body">{eventLine(e)}{e.note && ` · 조건: ${e.note}`}</p>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => toggle(e)}>{e.hidden ? '다시 보이게 하기' : '숨기기'}</Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export default function AdminPlace() {
  const confirm = useConfirm()
  const { storeId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [hiding, setHiding] = useState(false)
  const [showing, setShowing] = useState(false)
  const valid = /^\d{1,15}$/.test(storeId)
  const { data, isError, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['admin', 'place', storeId],
    queryFn: () => AdminApi.getStore(Number(storeId)),
    enabled: valid,
    staleTime: 0,
  })
  // 손님 화면에 남아 있는 목록과 상세도 새로 받게 한다
  const reload = () => Promise.all([['admin'], ['restaurants'], ['markers']].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/admin/places'))

  const show = async () => {
    const msg = data.store.is_verified
      ? '손님 화면에 다시 보이게 할까요?'
      : `아직 공개 확인이 안 된 식당입니다.\n인증(${parseCerts(data.store.certs).join(', ') || '없음'})이 지금도 유효한지 확인하셨나요?`
    if (!(await confirm(msg))) return
    setShowing(true)
    try {
      await AdminApi.showStore(Number(storeId), true, null)
      toast.success('손님 화면에 다시 보입니다.')
      await reload()
    } catch (e) {
      toast.error(e.message)
    } finally {
      setShowing(false)
    }
  }

  const store = data?.store
  const shown = store?.is_verified && !store.is_closed
  return (
    <>
      <header className="admin-head tool-head">
        <button type="button" onClick={back}><Icon name="arrow-left" size={16} />목록</button>
        <h1>{store?.store_name ?? '식당 관리'}</h1>
      </header>
      <main className="usage">
        {isError && !data ? (
          <EmptyState title="식당을 불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !valid || data === null ? (
          <EmptyState title="식당을 찾을 수 없어요" description="지워졌거나 번호가 잘못되었어요." actionLabel="목록으로" onAction={() => navigate('/admin/places')} />
        ) : !data ? <div className="ow-loading">불러오는 중…</div> : (
          <>
            <Card title="손님에게 보이는지" action={<StoreState store={store} />}>
              <p className="usage-sub">
                {shown ? '지도와 목록에 나와요.' : data.reviewing ? '서류 심사 중이에요. 서류 심사에서 승인하면 보입니다.' : '지도와 목록에 나오지 않아요.'}
              </p>
              <div className="status-buttons">
                {shown
                  ? <Button size="sm" variant="danger-ghost" onClick={() => setHiding(true)}>숨기기</Button>
                  : <Button size="sm" disabled={showing || data.reviewing} onClick={show}>다시 보이게 하기</Button>}
                {shown && <Button size="sm" variant="ghost" onClick={() => navigate(`/r/${store.id}`)}>손님 화면으로 보기</Button>}
              </div>
            </Card>
            {data.reports.length > 0 && (
              <Card title={`손님 신고 ${data.reports.length}건`} sub="고친 뒤 신고 · 문의에서 처리로 바꾸세요">
                <ul className="status-list">
                  {data.reports.map((f) => (
                    <li key={f.id}><div><strong>{reasonName('report', f.reason)}</strong><small>{timeLabel(f.created_at)}</small></div>{f.body && <p className="tool-body">{f.body}</p>}</li>
                  ))}
                </ul>
                <Button size="sm" variant="ghost" onClick={() => navigate('/admin/feedback')} style={{ marginTop: 12 }}>신고 · 문의로 가기</Button>
              </Card>
            )}
            <NewsCard storeId={store.id} />
            <EventsCard storeId={store.id} />
            <MenuTips storeId={store.id} />
            <Card title="정보 고치기"><EditForm key={dataUpdatedAt} store={store} owned={data.owned} onSaved={reload} /></Card>
            <Card title="이 식당의 작업 기록"><LogList store={store.id} /></Card>
          </>
        )}
      </main>
      {hiding && <HideModal store={store} onClose={() => setHiding(false)} onDone={reload} />}
    </>
  )
}
