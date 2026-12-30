// 신고 · 문의 (/help). 문의는 회원만, 권리 침해 신고는 누구나 보낸다
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { useAppState } from '@/shared/hooks/useAppState'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { SupportApi } from '../api/support.api'
import { EMAIL, KIND_NAMES, MAX_BODY, REASONS, reasonName, STATUS_NAMES } from '../lib/feedback'
import { dropDraft, FIRST_TOPICS, readDraft } from '../lib/helpBot'
import '../components/support.css'
import { locale, storeName, tr } from '@/core/i18n'

const KINDS = [
  ['inquiry', 'message', '이용 문의', '이용 방법, 오류, 개인정보 등 무엇이든 물어보세요'],
  ['rights', 'shield', '권리 침해 신고', '내 사진, 글, 얼굴, 상표가 허락 없이 쓰였을 때'],
]
const PRIVACY = {
  inquiry: '적은 내용을 답변하는 데만 쓰고, 처리한 뒤 3년이 지나거나 탈퇴하면 지웁니다. 건강 정보나 주민등록번호는 적지 말아 주세요.',
  rights: '적은 내용과 연락처를 권리 침해를 확인하고 답을 드리는 데만 쓰고, 처리한 뒤 3년이 지나면 지웁니다. 신분증 사진, 건강 정보, 주민등록번호는 보내지 말아 주세요.',
}

function FeedbackForm({ kind, storeId }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  // 챗봇에서 넘어왔으면 적은 글이 들어 있다. 보내기는 손님이 직접 누른다
  const [draft] = useState(() => (kind === 'inquiry' ? readDraft() : {}))
  const [reason, setReason] = useState(REASONS[kind].some(([key]) => key === draft.reason) ? draft.reason : '')
  const [target, setTarget] = useState('')
  const [body, setBody] = useState(typeof draft.body === 'string' ? draft.body : '')
  const [contact, setContact] = useState('')
  const [busy, setBusy] = useState(false)
  const rights = kind === 'rights'
  useEffect(() => { if (kind === 'inquiry') dropDraft() }, [kind])

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      // 상세에서 온 신고는 식당 번호를 함께 보내고, 아니면 어디에 있는지 적은 글을 내용 앞에 붙인다
      const text = rights && target.trim() ? `[위치] ${target.trim()}\n${body.trim()}` : body
      await SupportApi.send({ kind, reason, body: text, storeId, contact: rights ? contact : null })
      toast.success(rights ? tr('신고를 받았습니다. 확인한 뒤 적어 주신 연락처로 답을 드릴게요.') : tr('문의를 받았습니다. 답변이 오면 알림으로 알려드릴게요.'))
      setReason('')
      setTarget('')
      setBody('')
      setContact('')
      queryClient.invalidateQueries({ queryKey: ['my-feedback'] })
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>{rights ? tr('권리 침해 신고') : tr('이용 문의')}</h2>
      <div>
        <label className="label" htmlFor="fb-reason">{rights ? tr('어떤 권리인가요?') : tr('무엇에 대한 문의인가요?')} <span className="req">*</span></label>
        <select id="fb-reason" className="select" required value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="" disabled>{tr('골라 주세요')}</option>
          {REASONS[kind].map(([key, name]) => <option key={key} value={key}>{tr(name)}</option>)}
        </select>
      </div>
      {rights && !storeId && (
        <div>
          <label className="label" htmlFor="fb-target">{tr('어느 식당의 무엇인가요?')}{' '}<span className="req">*</span></label>
          <input id="fb-target" className="input" required maxLength={200} value={target} onChange={(e) => setTarget(e.target.value)} placeholder={tr('예) 바른식당 상세의 대표 사진')} />
        </div>
      )}
      <div>
        <label className="label" htmlFor="fb-body">{tr('내용')}{' '}<span className="req">*</span></label>
        <textarea id="fb-body" className="textarea" rows={6} required maxLength={rights ? MAX_BODY - 220 : MAX_BODY} value={body} onChange={(e) => setBody(e.target.value)}
          placeholder={rights ? tr('어떤 부분이 권리를 침해하는지, 원본이 어디 있는지 적어 주세요.') : tr('궁금한 점을 적어 주세요. 오류라면 어떤 화면에서 무엇을 눌렀는지 적어 주시면 빨리 찾을 수 있어요.')} />
      </div>
      {rights && (
        <div>
          <label className="label" htmlFor="fb-contact">{tr('답을 받을 이메일이나 전화번호')}{' '}<span className="req">*</span></label>
          <input id="fb-contact" className="input" required minLength={5} maxLength={100} value={contact} onChange={(e) => setContact(e.target.value)} />
        </div>
      )}
      <p className="support-privacy">{tr(PRIVACY[kind])}</p>
      <Button type="submit" size="lg" block disabled={busy}>{busy ? tr('보내는 중…') : tr('보내기')}</Button>
    </form>
  )
}

function Mine() {
  const { data, isError, refetch } = useQuery({ queryKey: ['my-feedback'], queryFn: SupportApi.mine, staleTime: 0 })
  return (
    <section className="card">
      <h2>{tr('내가 보낸 내용')}</h2>
      {isError ? (
        <>
          <p className="support-none">{tr('보낸 내용을 불러오지 못했어요.')}</p>
          <button type="button" className="support-link" onClick={() => refetch()}>{tr('다시 시도')}</button>
        </>
      ) : !data ? <p className="support-none">{tr('불러오는 중이에요.')}</p> : !data.length ? <p className="support-none">{tr('아직 보낸 내용이 없어요.')}</p> : (
        <ul className="support-list">
          {data.map((f) => (
            <li key={f.id}>
              <div className="support-list-head">
                <strong>{f.store_name ? storeName(f.store_name) : tr(KIND_NAMES[f.kind])} · {tr(reasonName(f.kind, f.reason))}</strong>
                <span className={f.status}>{f.kind === 'inquiry' && f.status === 'done' ? tr('답변 완료') : tr(STATUS_NAMES[f.status])}</span>
              </div>
              <small>{new Date(f.created_at).toLocaleDateString(locale())}</small>
              {f.body && <p>{f.body}</p>}
              {f.reply && <div className="support-reply"><strong>{tr('답변')}</strong><p>{f.reply}</p></div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default function Help() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [fromBot] = useState(() => 'body' in readDraft()) // 챗봇에서 문의하러 왔으면 챗봇을 다시 권하지 않는다
  const { off } = useAppState()
  const kind = params.get('kind') === 'rights' ? 'rights' : 'inquiry'
  const storeId = /^\d{1,15}$/.test(params.get('store') ?? '') ? Number(params.get('store')) : null

  return (
    <MobileFrame as="main" wide>
      <div className="support">
        <div className="support-top">
          <button className="ow-back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))} aria-label={tr('뒤로')}><Icon name="arrow-left" size={24} /></button>
          <h1>{tr('신고 · 문의')}</h1>
        </div>
        <p className="support-mail">이메일 문의: <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
        {kind === 'inquiry' && !fromBot && (
          <section className="card hb-card">
            <h2>{tr('바로 답을 찾아보세요')}</h2>
            <p>{tr('자주 묻는 것은 챗봇이 기다리지 않게 바로 알려 드려요.')}</p>
            <div className="hb-chips">
              {FIRST_TOPICS.slice(0, 4).map((t) => <button key={t.key} type="button" className="chip" onClick={() => navigate(`/help/bot?q=${t.key}`, { state: { fromHelp: true } })}>{tr(t.ask)}</button>)}
            </div>
            <Button block onClick={() => navigate('/help/bot', { state: { fromHelp: true } })}>{tr('챗봇에게 물어보기')}</Button>
          </section>
        )}
        <div className="support-kinds" role="group" aria-label={tr('종류')}>
          {KINDS.map(([key, icon, name, desc]) => (
            <button key={key} type="button" aria-pressed={kind === key} onClick={() => setParams({ kind: key }, { replace: true })}>
              <Icon name={icon} size={24} /><span><strong>{tr(name)}</strong><small>{tr(desc)}</small></span>
            </button>
          ))}
        </div>
        {off.feedback !== undefined ? (
          <section className="card"><p className="support-none">{off.feedback || tr('지금은 신고와 문의를 받지 않고 있어요. 잠시 후 다시 시도해 주세요.')}</p></section>
        ) : kind === 'inquiry' && !user ? (
          <section className="card support-login">
            <h2>{tr('로그인하고 문의하기')}</h2>
            <p>{tr('답변을 앱 알림으로 보내 드리려면 로그인이 필요해요. 전화번호나 영업시간이 틀린 식당은 로그인하지 않아도 식당 상세의 ‘정보가 달라요’로 알려 주실 수 있어요.')}</p>
            <Button block onClick={() => navigate('/login', { state: { feature: 'help' } })}>{tr('로그인하기')}</Button>
            <p className="support-mail">{tr('로그인하기 어려우면 이메일로 보내 주세요. 답변도 이메일로 드려요.')} <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
          </section>
        ) : (
          <FeedbackForm key={kind} kind={kind} storeId={kind === 'rights' ? storeId : null} />
        )}
        {user && <Mine />}
      </div>
    </MobileFrame>
  )
}
