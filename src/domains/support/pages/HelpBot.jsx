// 도움말 챗봇 (/help/bot). 정해 둔 답을 바로 보여 주고, 모르는 것은 문의로 넘긴다. 사람으로 오해하지 않게 '자동 답변'이라고 적는다
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/domains/auth'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { lang, tr } from '@/core/i18n'
import { findAnswer, FIRST_TOPICS, keepDraft, MORE_TOPICS, topicBy } from '../lib/helpBot'
import '../components/support.css'

const EMAIL = 'leehyobum12@gmail.com' // 이용약관에 적힌 문의 주소

const Bot = ({ children }) => <div className="hb-bubble"><small>{tr('자동 답변')}</small>{children}</div>

function Answer({ turn, last, onAsk, onDone, onGo }) {
  const { user } = useAuth()
  const { topic, note, health } = turn
  if (note) return <Bot><p>{note}</p></Bot>
  if (!topic) {
    return (
      <Bot>
        <p>{health ? tr(health) : tr('이 질문은 제가 정확히 답하기 어려워요. 문의로 보내 주시면 확인하고 답변을 알림으로 알려 드릴게요.')}</p>
        {!health && <Button block onClick={() => onAsk(turn)}>{tr('이 내용으로 문의 남기기')}</Button>}
      </Bot>
    )
  }
  return (
    <>
      <Bot>
        <p>{tr(topic.answer)}</p>
        <Button block onClick={() => onGo(topic.to[1])}>{tr(topic.to[0])}</Button>
      </Bot>
      {/* 문의는 로그인해야 보낼 수 있어서, 로그인이 안 되는 사람에게는 이메일을 알려 준다 */}
      {topic.email && !user ? (
        <div className="hb-bubble"><p>{tr('그래도 안 되면 이메일로 알려 주세요.')} <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p></div>
      ) : last && topic.key !== 'rights' && (
        <div className="hb-chips" role="group" aria-label={tr('해결됐나요?')}>
          <span>{tr('해결됐나요?')}</span>
          <button type="button" className="chip" onClick={onDone}>{tr('해결됐어요')}</button>
          <button type="button" className="chip" onClick={() => onAsk(turn)}>{tr('아니요, 문의할게요')}</button>
        </div>
      )}
    </>
  )
}

export default function HelpBot() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const fromHelp = useLocation().state?.fromHelp === true
  // 신고 · 문의로 돌아갈 때 방문 기록을 새로 쌓으면, 뒤로 가기가 두 화면만 오가며 빠져나가지 못한다
  const backToHelp = () => (fromHelp ? navigate(-1) : navigate('/help', { replace: true }))
  const go = (to) => (to === '/help' ? backToHelp() : navigate(to, { replace: to.startsWith('/help') }))
  const [turns, setTurns] = useState(() => {
    const topic = topicBy(params.get('q'))
    return topic ? [{ text: tr(topic.ask), topic, picked: true }] : []
  })
  const [text, setText] = useState('')
  const [more, setMore] = useState(false)
  const log = useRef(null)

  // 답이 길어도 처음부터 읽을 수 있게 새 질문을 화면 위로 올린다
  useEffect(() => { if (turns.length) log.current?.lastElementChild?.scrollIntoView({ block: 'start' }) }, [turns])

  const pick = (topic) => setTurns((all) => [...all, { text: tr(topic.ask), topic, picked: true }])
  const submit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    setTurns((all) => [...all, { text: text.trim(), ...findAnswer(text, lang()) }])
    setText('')
  }
  // 직접 적은 글만 옮긴다. 단추를 눌러 물은 것은 종류만 골라 둔다
  const ask = (turn) => {
    keepDraft({ reason: turn.topic?.reason ?? turn.reason ?? '', body: turn.picked ? '' : turn.text ?? '' })
    backToHelp()
  }
  const done = () => setTurns((all) => [...all, { thanks: true }])

  return (
    <MobileFrame as="main" wide>
      <div className="support hb">
        <div className="support-top">
          <button className="ow-back" onClick={backToHelp} aria-label={tr('뒤로')}><Icon name="arrow-left" size={24} /></button>
          <h1>{tr('도움말 챗봇')}</h1>
          <button type="button" className="support-link hb-human" onClick={() => ask(turns.findLast((t) => t.text) ?? {})}>{tr('문의 남기기')}</button>
        </div>

        <div className="hb-log" ref={log} role="log" aria-label={tr('도움말 챗봇')}>
          <Bot><p>{tr('앱 이용에 관해 자주 묻는 것을 바로 알려 드려요. 사람에게 물어보고 싶으면 언제든 위의 ‘문의 남기기’를 눌러 주세요.')}</p></Bot>
          {turns.map((turn, i) => (turn.thanks ? <Bot key={i}><p>{tr('다행이에요. 더 궁금한 점이 있으면 적어 주세요.')}</p></Bot> : (
            <div className="hb-turn" key={i}>
              <p className="hb-bubble hb-me">{turn.text}</p>
              <Answer turn={turn} last={i === turns.length - 1} onAsk={ask} onDone={done} onGo={go} />
            </div>
          )))}
        </div>

        <div className="hb-chips" role="group" aria-label={tr('자주 묻는 질문')}>
          <span>{tr('자주 묻는 질문')}</span>
          {[...FIRST_TOPICS, ...(more ? MORE_TOPICS : [])].map((t) => <button key={t.key} type="button" className="chip" onClick={() => pick(t)}>{tr(t.ask)}</button>)}
          {!more && <button type="button" className="chip" onClick={() => setMore(true)}>{tr('다른 질문 보기')}</button>}
        </div>

        <form className="hb-ask" onSubmit={submit}>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} enterKeyHint="send" autoComplete="off"
            placeholder={tr('궁금한 점을 적어 주세요')} aria-label={tr('궁금한 점을 적어 주세요')} />
          <button type="submit" aria-label={tr('보내기')}><Icon name="arrow-up" size={22} strokeWidth={2.6} /></button>
        </form>
      </div>
    </MobileFrame>
  )
}
