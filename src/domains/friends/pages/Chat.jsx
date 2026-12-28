// 친구와의 대화 (/friends/:room). 글과 식당만 오간다
import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { ListWait } from '@/shared/ui/loading/Loading'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { useToast } from '@/shared/ui/ToastProvider'
import { storeName, tr } from '@/core/i18n'
import { FriendsApi } from '../api/friends.api'
import FriendsFrame from '../components/FriendsFrame'
import ReportSheet from '../components/ReportSheet'
import Sheet from '../components/Sheet'
import StoreSheet from '../components/StoreSheet'
import { useChat } from '../hooks/useChat'
import { useFriendAction } from '../hooks/useFriends'
import { dayOf, isId, TEXT_MAX, timeOf } from '../lib/friends'

export default function Chat() {
  const { room } = useParams()
  const navigate = useNavigate()
  if (!isId(room)) return <FriendsFrame title={tr('친구')} back="/friends"><EmptyState title={tr('친구를 찾을 수 없어요.')} actionLabel={tr('친구 화면으로')} onAction={() => navigate('/friends', { replace: true })} /></FriendsFrame>
  return <Room key={room} id={room} />
}

function Room({ id }) {
  const navigate = useNavigate()
  const confirm = useConfirm()
  const toast = useToast()
  const queryClient = useQueryClient()
  const chat = useChat(id)
  const { data, isError, error } = chat
  const [open, setOpen] = useState(null) // menu, report, store
  const leave = () => {
    queryClient.invalidateQueries({ queryKey: ['friends'] })
    navigate('/friends', { replace: true })
  }
  const end = useFriendAction(() => FriendsApi.end(id), leave)
  const block = useFriendAction(() => FriendsApi.block(id), () => { toast.success(tr('차단했어요.')); leave() })
  const { name } = data ?? {}
  const ask = async (kind) => {
    setOpen(null)
    const message = kind === 'end' ? tr('{name} 님과 친구를 끊을까요?\n서로 메시지를 보낼 수 없고, 대화는 30일 뒤에 지워져요. 상대에게는 알리지 않아요.', { name })
      : tr('{name} 님을 차단할까요?\n차단하면 서로 메시지와 초대를 보낼 수 없어요. 상대에게는 알리지 않아요.', { name })
    if (await confirm(message, { danger: true, confirmLabel: kind === 'end' ? tr('친구 끊기') : tr('차단하기') })) (kind === 'end' ? end : block).mutate()
  }

  if (!data) {
    return (
      <FriendsFrame title={tr('친구')} back="/friends">
        {isError ? <EmptyState title={tr('메시지를 불러오지 못했어요')} description={error.message} actionLabel={tr('다시 시도')} onAction={() => chat.refetch()} /> : <ListWait />}
      </FriendsFrame>
    )
  }
  const pickStore = (store) => {
    setOpen(null)
    chat.send({ store: store.id, name: store.store_name })
  }
  return (
    <FriendsFrame title={name} back="/friends"
      action={<button type="button" className="fr-more" aria-haspopup="dialog" onClick={() => setOpen('menu')}>{tr('신고 · 차단')}</button>}
      foot={data.ended ? <p className="fr-hint fr-center">{tr('끝난 대화예요. 메시지는 30일 뒤에 지워져요.')}</p>
        : data.open ? <Composer onSend={(text) => chat.send({ text })} onStore={() => setOpen('store')} />
        : <Button size="lg" block onClick={() => setOpen('store')}><Icon name="store" size={20} />{tr('식당 보내기')}</Button>}>
      <Messages {...chat} messages={data.messages} more={data.more} ended={data.ended} />
      {open === 'store' && <StoreSheet onPick={pickStore} onClose={() => setOpen(null)} />}
      {open === 'report' && <ReportSheet friend={id} name={name} messages={data.messages} onClose={() => setOpen(null)} onDone={(blocked) => { setOpen(null); if (blocked) leave() }} />}
      {open === 'menu' && (
        <Sheet title={tr('{name} 님', { name })} onClose={() => setOpen(null)}>
          <div className="fr-stack">
            <Button size="lg" variant="soft" onClick={() => setOpen('report')}>{tr('신고하기')}</Button>
            <Button size="lg" variant="soft" disabled={block.isPending} onClick={() => ask('block')}>{tr('차단하기')}</Button>
            {!data.ended && <Button size="lg" variant="soft" disabled={end.isPending} onClick={() => ask('end')}>{tr('친구 끊기')}</Button>}
          </div>
        </Sheet>
      )}
    </FriendsFrame>
  )
}

/** 아래 끝을 보고 있을 때만 새 메시지를 따라 내려간다. 지난 메시지를 더 받으면 읽던 자리를 지킨다 */
function useStayAtEnd(messages, sending) {
  const last = useRef({ height: 0, first: null, sending: 0 })
  const first = messages[0]?.id
  const end = messages.at(-1)?.id
  useLayoutEffect(() => {
    const page = document.documentElement
    const before = last.current
    const wasAtEnd = !before.height || before.height - window.scrollY - window.innerHeight < 120
    if (before.height && first !== before.first && before.first) window.scrollBy(0, page.scrollHeight - before.height)
    else if (wasAtEnd || sending > before.sending) window.scrollTo(0, page.scrollHeight)
    last.current = { height: page.scrollHeight, first, sending }
  }, [first, end, sending])
}

function Messages({ messages, more, ended, outbox, loadOlder, loadingOlder, resend, drop, like }) {
  useStayAtEnd(messages, outbox.length)
  const all = [...messages, ...outbox]
  return (
    <>
      {more ? <Button variant="ghost" size="sm" className="fr-older" disabled={loadingOlder} onClick={loadOlder}>{tr('이전 메시지 보기')}</Button>
        : <p className="fr-hint fr-center">{tr('두 사람만 볼 수 있고, 신고하면 고른 메시지만 운영자가 봐요. 메시지는 1년 뒤에 지워져요. 돈이나 인증 번호를 달라는 메시지는 신고해 주세요.')}</p>}
      <ol className="fr-talk" aria-live="polite">
        {all.map((m, i) => {
          const day = dayOf(m.at)
          return (
            <Fragment key={m.id}>
              {(!i || dayOf(all[i - 1].at) !== day) && <li className="fr-day">{day}</li>}
              <li className={m.mine ? 'fr-msg mine' : 'fr-msg'}>
                {m.text ? <p className="fr-bubble">{m.text}</p> : <StoreCard message={m} ended={ended} onLike={like} />}
                {m.failed ? (
                  <div className="fr-failed" role="alert"><span>{m.failed}</span><button type="button" onClick={() => resend(m)}>{tr('다시 보내기')}</button><button type="button" onClick={() => drop(m.id)}>{tr('지우기')}</button></div>
                ) : <time dateTime={m.at}>{outbox.includes(m) ? tr('보내는 중') : timeOf(m.at)}</time>}
              </li>
            </Fragment>
          )
        })}
      </ol>
    </>
  )
}

function StoreCard({ message: { id, mine, store, name, liked }, ended, onLike }) {
  return (
    <div className="card fr-store">
      <small><Icon name="store" size={16} />{tr('식당')}</small>
      <strong>{storeName(name)}</strong>
      {store ? <Link to={`/r/${store}`} state={{ fromApp: true }} className="btn btn-ghost btn-sm">{tr('식당 보기')}</Link> : <span className="fr-hint">{tr('지금은 볼 수 없는 식당이에요.')}</span>}
      {mine ? liked && <span className="fr-liked"><Icon name="heart" size={16} />{tr('친구가 여기 좋대요')}</span>
        : <button type="button" className={`chip ${liked ? 'on' : ''}`} aria-pressed={liked} disabled={ended} onClick={() => onLike(id, !liked)}><Icon name="heart" size={16} />{tr('여기 좋아요')}</button>}
    </div>
  )
}

function Composer({ onSend, onStore }) {
  const [text, setText] = useState('')
  const box = useRef(null)
  const submit = (e) => {
    e?.preventDefault()
    if (!text.trim()) return
    onSend(text.trim())
    setText('')
    box.current?.focus()
  }
  // PC에서는 Enter로 보내고 Shift+Enter로 줄을 바꾼다. 휴대폰의 Enter는 줄바꿈이고, 한글을 조합하는 중의 Enter는 보내지 않는다
  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) submit(e)
  }
  return (
    <form className="fr-write" onSubmit={submit}>
      <button type="button" className="fr-plus" onClick={onStore} aria-label={tr('식당 보내기')}><Icon name="store" size={22} /></button>
      <div className="fr-grow" data-text={text}>
        <textarea ref={box} rows={1} value={text} maxLength={TEXT_MAX} placeholder={tr('메시지 쓰기')} aria-label={tr('메시지 쓰기')} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} />
      </div>
      <button type="submit" className="fr-send" disabled={!text.trim()} aria-label={tr('보내기')}><Icon name="arrow-up" size={22} /></button>
    </form>
  )
}
