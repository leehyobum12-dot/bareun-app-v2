// domains/chat/components/ChatPanel.jsx — AI 대화. 짧은 답 아래에 우리 DB의 식당 카드를 붙인다
import { useEffect, useRef } from 'react'
import Button from '@/shared/ui/Button'
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import SodiumBadge from '@/shared/ui/SodiumBadge'
import CertBadge from '@/shared/ui/CertBadge'
import { districtOf } from '@/shared/constants/region'
import { officialCerts } from '@/shared/utils/certs'
import { healthFit } from '@/domains/restaurant/lib/healthFit'
import { useChatStore } from '../stores/chatStore'
import { STARTERS } from '../config'
import './chat.css'

function PickCard({ restaurant: r, reason, fit, onOpen }) {
  return (
    <button type="button" className="chat-pick" onClick={() => onOpen(r.id)}>
      <Dish store={r} />
      <span className="chat-pick-text">
        <strong>{r.store_name}</strong>
        <small>{[r.main_menu, `${districtOf(r)} ${r.emd ?? ''}`.trim()].filter(Boolean).join(' · ')}</small>
        {reason && <span className="chat-pick-reason">{reason}</span>}
        <span className="chat-pick-badges">
          {/* AI가 놓쳤더라도 내 건강 조건과 겹치면 앱이 알린다 */}
          {fit.tone === 'warn' && <span className="na-badge na-danger"><span className="dot" />{fit.text}</span>}
          <SodiumBadge sodium={r.est_sodium_mg} isMeasurable={r.is_measurable} compact />
          {officialCerts(r.certs).map((c) => <CertBadge key={c} cert={c} />)}
        </span>
      </span>
      <Icon name="chevron-right" size={20} />
    </button>
  )
}

export default function ChatPanel({ avoidTags, diseases, onOpenStore, onClose }) {
  const { messages, pending, failed, ask, retry, restart } = useChatStore()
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

  const last = messages[messages.length - 1]
  const asked = messages.map((m) => m.role).lastIndexOf('user')
  const chips = messages.length === 0 ? STARTERS : last.role === 'assistant' ? last.suggestions : []

  return (
    <section className="chat-panel" aria-labelledby="chat-title">
      <div className="chat-head">
        <h2 id="chat-title">AI에게 물어보기</h2>
        {messages.length > 0 && <button type="button" className="chat-link" onClick={restart}>새 대화</button>}
        <button type="button" className="chat-close" onClick={onClose} aria-label="채팅 닫기"><Icon name="close" size={22} /></button>
      </div>

      <div className="chat-log" ref={logRef} role="log" aria-label="대화 내용" tabIndex={0}>
        {messages.length === 0 && (
          <p className="chat-bubble">드시고 싶은 음식이나 상황을 적어 주세요. 국가 인증 식당 중에서 골라 드릴게요.</p>
        )}
        {messages.map((m, i) => (
          // 대화는 뒤에 붙기만 하므로 순번을 key로 써도 된다
          <div key={i} className={`chat-turn chat-turn--${m.role}`} ref={i === asked ? askedRef : undefined}>
            <p className="chat-bubble">{m.text}</p>
            {m.picks?.map(({ restaurant, reason }) => (
              <PickCard key={restaurant.id} restaurant={restaurant} reason={reason}
                fit={healthFit(restaurant, avoidTags, diseases)} onOpen={onOpenStore} />
            ))}
          </div>
        ))}
        {pending && <p className="chat-bubble chat-wait"><span className="spinner" aria-hidden="true" />조건에 맞는 식당을 찾고 있어요</p>}
        {failed && (
          <div className="chat-failed" role="alert">
            <p>답변을 받지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>
            <Button size="sm" onClick={retry}>다시 시도</Button>
          </div>
        )}
        {!pending && !failed && chips.length > 0 && (
          <div className="chat-chips">
            {chips.map((c) => <button key={c} type="button" className="chip" onClick={() => ask(c)}>{c}</button>)}
          </div>
        )}
        <p className="chat-note">AI 답변은 틀릴 수 있고 의학적 조언이 아니에요. 이름이나 연락처 같은 개인정보는 적지 마세요.</p>
      </div>
    </section>
  )
}
