// domains/chat/components/ChatPanel.jsx — AI 대화. 짧은 답 아래에 우리 DB의 식당 카드를 붙인다
import { useEffect, useRef, useState } from 'react'
import Button from '@/shared/ui/Button'
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import SodiumBadge from '@/shared/ui/SodiumBadge'
import CertBadge from '@/shared/ui/CertBadge'
import { areaParts } from '@/domains/restaurant/lib/regions'
import { officialCerts } from '@/shared/utils/certs'
import { menuList } from '@/shared/utils/menu'
import { useAuth } from '@/domains/auth/providers/AuthProvider'
import { useToast } from '@/shared/ui/ToastProvider'
import { healthFit } from '@/domains/restaurant/lib/healthFit'
import { useChatStore } from '../stores/chatStore'
import { STARTERS } from '../config'
import './chat.css'
import { menuName, originalName, placeName, storeName, tr } from '@/core/i18n'

const MAX_MENUS = 3

/** 추천 이유에 나온 메뉴를 앞에 두고 강조한다. 메뉴가 많은 곳은 나머지를 개수로 줄인다 */
function PickMenus({ menus, reason }) {
  if (!menus.length) return null
  const said = (m) => Boolean(reason?.toLowerCase().includes(m.toLowerCase()))
  const shown = [...menus].sort((a, b) => said(b) - said(a)).slice(0, MAX_MENUS)
  const rest = menus.length - shown.length
  return (
    <span className="chat-pick-menus">
      {shown.map((m) => <span key={m} className={`chat-menu ${said(m) ? 'is-said' : ''}`}>{m}</span>)}
      {rest > 0 && <span className="chat-menu-rest">{tr('외 {rest}개', { rest })}</span>}
    </span>
  )
}

function PickCard({ restaurant: r, reason, order, fit, onOpen }) {
  const place = placeName(...areaParts(r), r.emd)
  return (
    <button type="button" className="chat-pick" onClick={() => onOpen(r.id)}>
      <span className="chat-pick-top">
        {/* '첫 번째 집은 어때?'라고 이어서 물을 수 있게 순서를 보여 준다 */}
        <span className="chat-pick-plate"><Dish store={r} /><b>{order}</b></span>
        <span className="chat-pick-title">
          <strong>{storeName(r.store_name)}{originalName(r.store_name) && <small className="name-ko" lang="ko">{r.store_name}</small>}</strong>
          {place && <small><Icon name="map-pin" size={15} />{place}</small>}
        </span>
        <Icon name="chevron-right" size={20} />
      </span>
      <PickMenus menus={menuList(r.main_menu).map(menuName)} reason={reason} />
      {reason && <span className="chat-pick-reason">{reason}</span>}
      <span className="chat-pick-badges">
        {/* AI가 놓쳤더라도 내 건강 조건과 겹치면 앱이 알린다 */}
        {fit.tone === 'warn' && <span className="na-badge na-danger"><span className="dot" />{fit.text}</span>}
        <SodiumBadge sodium={r.est_sodium_mg} isMeasurable={r.is_measurable} compact />
        {officialCerts(r.certs).map((c) => <CertBadge key={c} cert={c} />)}
      </span>
    </button>
  )
}

/** 질문이 외국의 AI 회사로 가므로, 처음 한 번 무엇이 어디로 가는지 알리고 동의를 받는다 */
function ConsentCard({ waiting, onAgree, onClose }) {
  const [busy, setBusy] = useState(false)
  const agree = async () => {
    setBusy(true)
    await onAgree()
    setBusy(false)
  }
  return (
    <section className="chat-consent" aria-labelledby="chat-consent-title">
      <h3 id="chat-consent-title">{tr('AI 이용 동의 (선택)')}</h3>
      <p>{tr('적어 주신 질문을 AI가 읽고 식당을 골라요. 건강 이야기를 적으시면 그 내용도 함께 전달돼요.')}</p>
      <dl>
        <div><dt>{tr('보내는 것')}</dt><dd>{tr('질문과 이 대화 내용')}</dd></div>
        <div><dt>{tr('보내지 않는 것')}</dt><dd>{tr('건강 설정, 이름, 이메일, 위치')}</dd></div>
        <div><dt>{tr('받는 곳')}</dt><dd>{tr('Cloudflare, Inc. (미국, 유럽 등)')}</dd></div>
        <div><dt>{tr('쓰는 목적')}</dt><dd>{tr('식당 추천 답변 만들기')}</dd></div>
        <div><dt>{tr('보관')}</dt><dd>{tr('답변을 만든 뒤 보관하지 않고, AI 학습에 쓰지 않아요')}</dd></div>
      </dl>
      <p>{tr('동의하지 않아도 지도와 목록은 그대로 쓰실 수 있고, 동의는 언제든 취소할 수 있어요.')}</p>
      {waiting && <p>{tr('동의하시면 적어 두신 질문 "{waiting}"에 바로 답해 드릴게요.', { waiting })}</p>}
      <div className="chat-consent-actions">
        <Button variant="secondary" size="sm" onClick={onClose}>{tr('나중에')}</Button>
        <Button size="sm" onClick={agree} disabled={busy}>{busy ? tr('저장 중…') : tr('동의하고 시작')}</Button>
      </div>
    </section>
  )
}

export default function ChatPanel({ avoidTags, diseases, onOpenStore, onClose }) {
  const { messages, pending, failed, ask, retry, restart, agreed, waiting, consent, consentError, withdraw } = useChatStore()
  const { user } = useAuth()
  const toast = useToast()
  const logRef = useRef(null)
  const askedRef = useRef(null)

  // 방금 한 질문을 맨 위에 맞춘다. 긴 답변도 질문 바로 아래에서 처음부터 읽을 수 있다
  useEffect(() => {
    const log = logRef.current
    if (askedRef.current) log.scrollTop = askedRef.current.offsetTop - 12
  }, [messages.length, pending, failed])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => { consent(user.id) }, [consent, user.id])

  const onWithdraw = async () => {
    try {
      await withdraw(user.id)
      toast.success(tr('AI 이용 동의를 취소했어요.'))
    } catch (error) {
      toast.error(error.message)
    }
  }

  const last = messages[messages.length - 1]
  const asked = messages.map((m) => m.role).lastIndexOf('user')
  const chips = messages.length === 0 ? STARTERS.map((s) => tr(s)) : last.role === 'assistant' ? last.suggestions : []

  return (
    <section className="chat-panel" aria-labelledby="chat-title">
      <div className="chat-head">
        <h2 id="chat-title">{tr('AI에게 물어보기')}</h2>
        {messages.length > 0 && <button type="button" className="chat-link" onClick={restart}>{tr('새 대화')}</button>}
        <button type="button" className="chat-close" onClick={onClose} aria-label={tr('채팅 닫기')}><Icon name="close" size={22} /></button>
      </div>

      <div className="chat-log" ref={logRef} role="log" aria-label={tr('대화 내용')} tabIndex={0}>
        {consentError && (
          <div className="chat-failed" role="alert">
            <p>{consentError}</p>
            {agreed === null && <Button size="sm" onClick={() => consent(user.id)}>{tr('다시 시도')}</Button>}
          </div>
        )}
        {agreed === null && !consentError && <p className="chat-bubble chat-wait"><span className="spinner" aria-hidden="true" />{tr('잠시만 기다려 주세요')}</p>}
        {agreed === false && <ConsentCard waiting={waiting} onAgree={() => consent(user.id, 'agree')} onClose={onClose} />}
        {agreed && messages.length === 0 && (
          <p className="chat-bubble">{tr('드시고 싶은 음식이나 상황을 적어 주세요. 정부·지자체 지정 식당 중에서 골라 드릴게요.')}</p>
        )}
        {messages.map((m, i) => (
          // 대화는 뒤에 붙기만 하므로 순번을 key로 써도 된다
          <div key={i} className={`chat-turn chat-turn--${m.role}`} ref={i === asked ? askedRef : undefined}>
            <p className="chat-bubble">{m.text}</p>
            {m.picks?.map(({ restaurant, reason }, order) => (
              <PickCard key={restaurant.id} restaurant={restaurant} reason={reason} order={order + 1}
                fit={healthFit(restaurant, avoidTags, diseases)} onOpen={onOpenStore} />
            ))}
          </div>
        ))}
        {pending && <p className="chat-bubble chat-wait"><span className="spinner" aria-hidden="true" />{tr('조건에 맞는 식당을 찾고 있어요')}</p>}
        {failed && (
          <div className="chat-failed" role="alert">
            <p>{tr('답변을 받지 못했어요. 잠시 뒤 다시 시도해 주세요.')}</p>
            <Button size="sm" onClick={retry}>{tr('다시 시도')}</Button>
          </div>
        )}
        {agreed && !pending && !failed && chips.length > 0 && (
          <div className="chat-chips">
            {chips.map((c) => <button key={c} type="button" className="chip" onClick={() => ask(c)}>{c}</button>)}
          </div>
        )}
        <p className="chat-note">{tr('AI 답변은 틀릴 수 있고 의학적 조언이 아니에요. 이름이나 연락처 같은 개인정보는 적지 마세요.')}
          {agreed && <> <button type="button" className="chat-withdraw" onClick={onWithdraw}>{tr('AI 이용 동의 취소')}</button></>}
        </p>
      </div>
    </section>
  )
}
