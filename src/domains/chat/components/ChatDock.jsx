// domains/chat/components/ChatDock.jsx — 화면 아래에 늘 있는 AI 질문 입력창
import { useState } from 'react'
import Icon from '@/shared/ui/Icon'
import { useChatStore } from '../stores/chatStore'
import { MAX_QUESTION } from '../config'
import './chat.css'
import { tr } from '@/core/i18n'

/** 로그인하지 않은 사람에게는 입력창 자리에 가입 안내를 보여 준다. 다 적은 뒤에 막히지 않게 한다 */
export function ChatDockLocked({ onJoin, onClose }) {
  return (
    <div className="chat-dock">
      <div className="chat-locked">
        <button type="button" className="chat-field chat-join" onClick={onJoin}>
          <span>{tr('AI에게 식당 추천받기')}</span>
          <b>{tr('가입하고 쓰기')}</b>
        </button>
        <button type="button" className="chat-close" aria-label={tr('닫기')} onClick={onClose}><Icon name="close" size={20} /></button>
      </div>
    </div>
  )
}

/** 관리자가 채팅을 꺼 둔 동안 */
export const ChatDockOff = ({ message }) => (
  <div className="chat-dock">
    <p className="chat-field chat-off">{message || tr('AI 추천은 잠시 쉬고 있어요. 지도와 목록은 그대로 쓰실 수 있어요.')}</p>
  </div>
)

export default function ChatDock({ onOpen }) {
  const [text, setText] = useState('')
  const { ask, messages, pending: answering, agreed, waiting, consentError } = useChatStore()
  // 동의 여부를 확인하는 동안에도 앞 질문이 기다리고 있으면 새로 쓴 글을 지우지 않는다
  const pending = answering || (agreed === null && Boolean(waiting) && !consentError)

  const submit = (e) => {
    e.preventDefault()
    onOpen()
    if (pending || !text.trim()) return
    ask(text)
    setText('')
  }

  return (
    <form className="chat-dock" onSubmit={submit}>
      <div className="chat-field">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onClick={onOpen}
          maxLength={MAX_QUESTION}
          enterKeyHint="send"
          autoComplete="off"
          placeholder={messages.length ? tr('이어서 물어보세요') : tr('AI에게 질문해 식당을 추천받아 보세요')}
          aria-label={tr('AI에게 물어보기')}
        />
        <button type="submit" className="chat-send" disabled={pending} aria-label={tr('보내기')}>
          <Icon name="arrow-up" size={22} strokeWidth={2.6} />
        </button>
      </div>
    </form>
  )
}
