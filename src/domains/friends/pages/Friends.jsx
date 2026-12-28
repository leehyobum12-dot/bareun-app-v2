// 친구 (/friends): 초대하기, 확인할 사람, 친구 목록. 가게 팔로우와 섞지 않는다
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import LegalModal from '@/shared/ui/LegalModal'
import { ListWait } from '@/shared/ui/loading/Loading'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { useToast } from '@/shared/ui/ToastProvider'
import { FRIENDS_RULES_DOC } from '@/shared/legal/termsContent'
import { storeName, tr } from '@/core/i18n'
import { FriendsApi } from '../api/friends.api'
import FriendsFrame, { Avatar } from '../components/FriendsFrame'
import InviteSheet from '../components/InviteSheet'
import NameForm from '../components/NameForm'
import Sheet from '../components/Sheet'
import { useFriendAction, useFriends } from '../hooks/useFriends'
import { dayOf, shortWhen } from '../lib/friends'

const REFRESH_MS = 20_000

function lastLine({ last, since, ended }) {
  if (ended) return tr('끝난 대화예요')
  if (!last) return tr('{day}부터 친구', { day: dayOf(since) })
  if (!last.store) return last.text
  return last.mine ? tr('{store} 식당을 보냈어요', { store: storeName(last.store) }) : tr('{store} 식당을 받았어요', { store: storeName(last.store) })
}

export default function Friends() {
  const { data, isError, error, refetch } = useFriends({ refetchInterval: (q) => (q.state.data ? REFRESH_MS : false) })
  return (
    <FriendsFrame title={tr('친구')}>
      {isError && !data ? <EmptyState title={tr('친구를 불러오지 못했어요')} description={error.message} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
        : !data ? <ListWait />
        : !data.name ? (
          <>
            <div className="fr-ask"><h2>{tr('친구와 식당을 주고받아요')}</h2><p>{tr('서로 받아들인 친구끼리만 이어져요. 먼저 친구에게 보일 별명을 정해 주세요.')}</p></div>
            <NameForm label={tr('시작하기')} />
          </>
        ) : <Board {...data} />}
    </FriendsFrame>
  )
}

function Board({ name, ban, waiting, friends, blocks, reports }) {
  const confirm = useConfirm()
  const toast = useToast()
  const [open, setOpen] = useState(null) // invite, name, rules
  const answer = useFriendAction(({ id, accept }) => FriendsApi.answerInvite(id, accept), (_, { who, accept }) => { if (accept) toast.success(tr('{name} 님과 친구가 되었어요.', { name: who })) })
  const unblock = useFriendAction(FriendsApi.unblock)
  const askUnblock = async (b) => {
    if (await confirm(tr('{name} 님 차단을 풀까요?\n친구가 다시 되려면 새로 초대해야 해요.', { name: b.name }), { confirmLabel: tr('풀기') })) unblock.mutate(b.id)
  }
  return (
    <>
      {ban && <p className="fr-ban" role="status">{ban.until ? tr('{day}까지 초대와 메시지를 보낼 수 없어요. 이유: {reason}', { day: dayOf(ban.until), reason: ban.reason }) : tr('지금은 초대와 메시지를 보낼 수 없어요. 이유: {reason}', { reason: ban.reason })} <Link to="/help">{tr('신고 · 문의')}</Link></p>}
      {!ban && <Button size="lg" block onClick={() => setOpen('invite')}><Icon name="user-plus" size={20} />{tr('친구 초대하기')}</Button>}

      {waiting.length > 0 && (
        <section className="mp-group">
          <h2>{tr('확인할 친구 {n}명', { n: waiting.length })}</h2>
          <ul className="card fr-list">
            {waiting.map((w) => (
              <li key={w.id} className="fr-wait">
                <Avatar name={w.name} />
                <p><strong>{w.name}</strong><small>{tr('내 초대를 받아들였어요. 내가 초대한 분이 맞나요?')}</small></p>
                <div>
                  <Button size="sm" disabled={answer.isPending} onClick={() => answer.mutate({ id: w.id, who: w.name, accept: true })}>{tr('맞아요')}</Button>
                  <Button size="sm" variant="ghost" disabled={answer.isPending} onClick={() => answer.mutate({ id: w.id, accept: false })}>{tr('아니에요')}</Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {friends.length > 0 ? (
        <section className="mp-group">
          <h2>{tr('친구 {n}명', { n: friends.filter((f) => !f.ended).length })}</h2>
          <ul className="card fr-list">
            {friends.map((f) => (
              <li key={f.id}>
                <Link to={`/friends/${f.id}`} className="fr-row">
                  <Avatar name={f.name} />
                  <p><strong>{f.name}</strong><small>{lastLine(f)}</small></p>
                  <span>{f.last && <time dateTime={f.last.at}>{shortWhen(f.last.at)}</time>}{f.unread > 0 && <b className="mp-count" aria-label={tr('안 읽은 메시지 {n}개', { n: f.unread })}>{f.unread > 99 ? '99+' : f.unread}</b>}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : !waiting.length && <EmptyState title={tr('아직 친구가 없어요')} description={tr('같이 밥 먹는 사람에게 초대를 보내 보세요.')} />}
      <p className="fr-hint">{tr('저장한 식당, 다녀온 곳, 밥 일기는 친구에게 보이지 않아요.')}</p>

      {reports.length > 0 && (
        <section className="mp-group">
          <h2>{tr('내가 한 신고')}</h2>
          <ul className="card fr-list">
            {reports.map((r) => <li key={r.id} className="fr-wait"><p><strong>{r.name}</strong><small>{dayOf(r.at)} · {r.result ? tr(r.result) : tr('확인하고 있어요')}</small></p></li>)}
          </ul>
        </section>
      )}
      {blocks.length > 0 && (
        <section className="mp-group">
          <h2>{tr('차단한 사람')}</h2>
          <ul className="card fr-list">
            {blocks.map((b) => <li key={b.id} className="fr-wait"><p><strong>{b.name}</strong></p><Button size="sm" variant="ghost" disabled={unblock.isPending} onClick={() => askUnblock(b)}>{tr('풀기')}</Button></li>)}
          </ul>
        </section>
      )}
      <div className="fr-links">
        <button type="button" className="fr-link" onClick={() => setOpen('name')}>{tr('내 별명 바꾸기 ({name})', { name })}</button>
        <button type="button" className="fr-link" onClick={() => setOpen('rules')}>{tr('이용 규칙 보기')}</button>
      </div>

      {open === 'invite' && <InviteSheet name={name} onClose={() => setOpen(null)} />}
      {open === 'name' && <Sheet title={tr('별명 바꾸기')} onClose={() => setOpen(null)}><NameForm name={name} label={tr('바꾸기')} onDone={() => setOpen(null)} /></Sheet>}
      {open === 'rules' && <LegalModal doc={FRIENDS_RULES_DOC} onClose={() => setOpen(null)} />}
    </>
  )
}
