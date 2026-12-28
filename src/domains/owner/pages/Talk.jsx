// 사장님 이야기: 목록, 글 하나와 댓글, 내 글. 내 가게 소개와 글쓰기는 TalkForm.jsx
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import LegalModal from '@/shared/ui/LegalModal'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { TALK_RULES_DOC } from '@/shared/legal/talkRules'
import { dayText } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import { TalkApi } from '../api/talk.api'
import { useTalk, useTalkPost, useTalkSave } from '../hooks/useTalk'
import { contactIn, FILTERS, pickTalks, REASONS, savedText, STAFF, styleText, TOPICS, whoText } from '../lib/talk'
import { Caught, TalkForm, TalkMe } from './TalkForm'
import './talk.css'

const koreaDay = (at) => dayText(new Date(Date.parse(at) + 9 * 3600_000).toISOString().slice(0, 10))

function Chips({ label, options, value, onChange }) {
  return (
    <div className="desk-chips" role="group" aria-label={label}>
      {options.map(([key, name]) => (
        <button key={key} type="button" className={`chip desk-chip ${value === key ? 'on' : ''}`} aria-pressed={value === key} onClick={() => onChange(key)}>{name}</button>
      ))}
    </div>
  )
}

function Ban({ ban }) {
  return (
    <section className="card desk-card">
      <h2>글쓰기가 제한되어 있어요</h2>
      <p className="field-hint">{ban.until ? `${koreaDay(ban.until)}까지예요. ` : ''}이유: {ban.reason}</p>
      <p className="field-hint">알림을 받은 날부터 30일 안에 신고 · 문의에서 이의를 낼 수 있어요.</p>
    </section>
  )
}

function Intro({ onOpen }) {
  return (
    <section className="card desk-card">
      <h2>내 가게를 소개해 주세요</h2>
      <p className="field-hint">별명과 업종을 적으면 글과 댓글을 쓰고, 비슷한 가게의 글을 골라 볼 수 있어요.</p>
      <Button block onClick={() => onOpen('talk-me')}>소개 적고 시작하기</Button>
    </section>
  )
}

function Row({ post, onOpen }) {
  return (
    <button type="button" className="card tk-row" onClick={onOpen}>
      <span className="tk-tags">
        <span className="tk-tag">{TOPICS[post.topic]}</span>
        {post.official && <span className="tk-tag official">운영자 읽을거리</span>}
        {post.alike && <span className="tk-tag alike">나와 비슷한 가게</span>}
        {post.mine && <span className="tk-tag">내 글</span>}
      </span>
      <strong>{post.title}</strong>
      <span className="tk-lead">{post.body}</span>
      <small>{[post.official ? '바른인증식당' : post.who?.name, whoText(post.who), koreaDay(post.at), post.comments > 0 && `댓글 ${post.comments}`, post.likes > 0 && `도움돼요 ${post.likes}`].filter(Boolean).join(' · ')}</small>
    </button>
  )
}

function Browse({ data, onOpen, onRules }) {
  const [filter, setFilter] = useState('all')
  const [topic, setTopic] = useState('')
  const posts = pickTalks(data.posts, { filter, topic })
  return (
    <OwnerPage title="사장님 이야기" sub="다른 사장님은 어떻게 하는지 묻고 나눠요">
      <div className="tk-notice">
        <p><strong>승인된 사장님만 볼 수 있어요.</strong> 가게 이름은 보이지 않아요. 손님·직원 이야기와 가격 맞추기는 올릴 수 없어요.</p>
        <button type="button" onClick={onRules}>이용 규칙</button>
      </div>
      {data.ban ? <Ban ban={data.ban} /> : !data.me ? <Intro onOpen={onOpen} />
        : <Button block onClick={() => onOpen('talk-form')}><Icon name="plus" size={20} />글쓰기</Button>}
      {data.me && <Chips label="보고 싶은 글" options={Object.entries(FILTERS)} value={filter} onChange={setFilter} />}
      <Chips label="이야깃거리" options={[['', '모두'], ...Object.entries(TOPICS)]} value={topic} onChange={setTopic} />
      {posts.length ? <div className="tk-list">{posts.map((p) => <Row key={p.id} post={p} onOpen={() => onOpen('talk-post', p.id)} />)}</div>
        : <EmptyState title={filter === 'all' ? '아직 올라온 글이 없어요' : '고른 조건에 맞는 글이 없어요'} description={filter === 'all' ? '궁금한 것을 먼저 물어보세요.' : '‘전체’를 누르면 다른 글을 볼 수 있어요.'} />}
      {filter === 'all' && data.gone.length > 0 && (
        <ul className="tk-gone">
          {data.gone.map((g) => <li key={g.id}>{koreaDay(g.at)}에 올라온 글을 {g.removed ? '이용 규칙에 따라 지웠어요.' : '확인하는 동안 가렸어요.'}</li>)}
        </ul>
      )}
    </OwnerPage>
  )
}

function Report({ store, target, onDone }) {
  const { busy, save } = useTalkSave(store.id)
  const [id] = useState(newId)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const needNote = ['rights', 'other'].includes(reason)
  const submit = async (e) => {
    e.preventDefault()
    if (await save(() => TalkApi.report(id, store.id, { post: target, reason, note: note.trim() }), '신고를 보냈어요. 확인하고 결과를 알려 드릴게요.')) onDone()
  }
  return (
    <form className="tk-report" onSubmit={submit}>
      <fieldset>
        <legend>신고하는 까닭</legend>
        {Object.entries(REASONS).map(([key, name]) => (
          <label key={key} className="ow-consent-check"><input type="radio" name={`why-${target}`} checked={reason === key} onChange={() => setReason(key)} /><span>{name}</span></label>
        ))}
      </fieldset>
      <label><span className="label">어떤 점이 문제인가요{!needNote && ' (선택)'}</span>
        <textarea className="input tk-text" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <div className="desk-buttons">
        <Button variant="ghost" type="button" onClick={onDone}>닫기</Button>
        <Button type="submit" disabled={busy || !reason || (needNote && note.trim().length < 2)}>{busy ? '보내는 중…' : '신고 보내기'}</Button>
      </div>
      <p className="field-hint">확인하는 동안 글을 최대 30일 가릴 수 있어요. 결과는 신고한 분과 글쓴이에게 알려요. 누가 신고했는지는 알리지 않아요.</p>
    </form>
  )
}

/** 도움돼요, 신고, 차단, 지우기. 글과 댓글이 함께 쓴다 */
function Tools({ store, item, name, canWrite, onEdit, onRemoved, onBlocked }) {
  const confirm = useConfirm()
  const { busy, save } = useTalkSave(store.id)
  const [reporting, setReporting] = useState(false)
  const comment = name === '댓글'
  const remove = async () => {
    if (!(await confirm(comment ? '이 댓글을 지울까요?' : '이 글을 지울까요?\n\n달린 댓글도 함께 지워지고 되돌릴 수 없어요.', { danger: true, confirmLabel: '지우기' }))) return
    // 먼저 목록으로 나가야 지운 글을 다시 불러오지 않는다
    onRemoved?.()
    await save(() => TalkApi.remove(item.id), `${comment ? '댓글' : '글'}을 지웠어요.`)
  }
  const block = async () => {
    if (await confirm(`${item.who.name} 사장님을 차단할까요?\n\n서로의 글과 댓글이 보이지 않아요. 내 글에서 풀 수 있어요.`, { danger: true, confirmLabel: '차단하기' })) {
      onBlocked?.()
      await save(() => TalkApi.block(store.id, item.id), '차단했어요.')
    }
  }
  return (
    <>
      <div className="tk-tools">
        {item.mine ? (
          <>
            {item.likes > 0 && <span>도움돼요 {item.likes}</span>}
            {onEdit && <button type="button" onClick={onEdit}>고치기</button>}
            <button type="button" disabled={busy} onClick={remove}>지우기</button>
          </>
        ) : (
          <>
            <button type="button" className={item.liked ? 'on' : ''} aria-pressed={item.liked} disabled={busy || !canWrite} onClick={() => save(() => TalkApi.like(store.id, item.id, !item.liked))}>
              <Icon name="heart" size={16} />도움돼요{item.likes > 0 && ` ${item.likes}`}</button>
            <button type="button" aria-expanded={reporting} onClick={() => setReporting(!reporting)}>신고</button>
            {item.who && <button type="button" disabled={busy} onClick={block}>차단</button>}
          </>
        )}
      </div>
      {reporting && <Report store={store} target={item.id} onDone={() => setReporting(false)} />}
    </>
  )
}

function Comment({ store, item, canWrite }) {
  if (item.gone) return <li className="tk-comment gone">{item.gone === 'removed' ? '이용 규칙에 따라 지운 댓글이에요.' : '운영자가 확인하는 동안 가린 댓글이에요.'}</li>
  return (
    <li className="tk-comment">
      <p className="tk-who"><strong>{item.who?.name}</strong> {item.who?.food} · {koreaDay(item.at)}</p>
      <p className="tk-body">{item.body}</p>
      {item.held && <p className="field-hint">운영자가 확인하고 있어요. 아직 다른 사장님에게 보이지 않아요.</p>}
      <Tools store={store} item={item} name="댓글" canWrite={canWrite} />
    </li>
  )
}

function Write({ store, post, all }) {
  const { busy, save } = useTalkSave(store.id)
  const [id, setId] = useState(newId)
  const [body, setBody] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    if (await save(() => TalkApi.comment(id, store.id, post, body.trim()), savedText('댓글을'))) {
      setBody('')
      setId(newId())
    }
  }
  return (
    <form className="tk-write" onSubmit={submit}>
      <label><span className="label">댓글 쓰기</span>
        <textarea className="input tk-text" maxLength={500} value={body} placeholder="내 가게에서는 어떻게 하는지 알려 주세요" onChange={(e) => setBody(e.target.value)} /></label>
      <Caught text={body} all={all} />
      <Button type="submit" block disabled={busy || !body.trim() || Boolean(contactIn(body))}>{busy ? '올리는 중…' : '댓글 올리기'}</Button>
    </form>
  )
}

function Post({ store, id, data, onOpen, onBack, onRules }) {
  const { data: post, isLoading, isError, error, refetch } = useTalkPost(store.id, id)
  if (isLoading) return <div className="ow-loading">불러오는 중…</div>
  if (!post || isError) {
    return <OwnerPage title="사장님 이야기" onBack={onBack}><EmptyState title="글을 열 수 없어요" description={error?.message} actionLabel="다시 시도" onAction={() => refetch()} /></OwnerPage>
  }
  const canWrite = Boolean(data.me) && !data.ban
  const alive = post.comments.filter((c) => !c.gone).length
  return (
    <OwnerPage title={post.title} sub={TOPICS[post.topic]} className="tk-page" onBack={onBack}>
      <section className="card desk-card">
        <p className="tk-who"><strong>{post.official ? '바른인증식당 운영자' : post.who?.name}</strong> {[whoText(post.who), koreaDay(post.at), post.edited && '고침'].filter(Boolean).join(' · ')}</p>
        <p className="tk-body">{post.body}</p>
        {!post.live && <p className="tk-stop soft"><strong>지금은 나에게만 보여요</strong>내 글에서 까닭을 볼 수 있어요.</p>}
        <Tools store={store} item={post} name="글" canWrite={canWrite} onEdit={post.mine ? () => onOpen('talk-form', post.id) : undefined} onRemoved={onBack} onBlocked={onBack} />
      </section>
      <div className="tk-notice">
        <p>{post.official ? '공개된 자료를 정리한 글이에요. 바뀔 수 있으니 위생·법·세금은 공식 안내를 확인해 주세요.' : '사장님들의 경험이에요. 위생·법·세금은 공식 안내를 꼭 확인해 주세요.'}</p>
        <button type="button" onClick={onRules}>이용 규칙</button>
      </div>
      <section className="card desk-card">
        <h2>댓글 {alive}</h2>
        {post.comments.length > 0 && <ul className="tk-comments">{post.comments.map((c) => <Comment key={c.id} store={store} item={c} canWrite={canWrite} />)}</ul>}
        {post.live && (canWrite ? <Write store={store} post={post.id} all={data.check_all} />
          : data.ban ? <p className="field-hint">글쓰기가 제한되어 댓글을 쓸 수 없어요.</p>
            : <Button variant="soft" block onClick={() => onOpen('talk-me')}>내 가게 소개를 적고 댓글 쓰기</Button>)}
      </section>
    </OwnerPage>
  )
}

function Appeal({ store, id }) {
  const { busy, save } = useTalkSave(store.id)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  if (!open) return <Button size="sm" variant="soft" onClick={() => setOpen(true)}>의견 내기</Button>
  const submit = (e) => {
    e.preventDefault()
    save(() => TalkApi.appeal(id, text.trim()), '의견을 보냈어요. 확인하고 결과를 알려 드릴게요.')
  }
  return (
    <form className="tk-report" onSubmit={submit}>
      <label><span className="label">의견</span>
        <textarea className="input tk-text" maxLength={500} value={text} placeholder="왜 문제가 없는지 적어 주세요. 한 번 낼 수 있어요." onChange={(e) => setText(e.target.value)} /></label>
      <Button type="submit" disabled={busy || text.trim().length < 2}>{busy ? '보내는 중…' : '의견 보내기'}</Button>
    </form>
  )
}

const stateOf = (p) => p.status === 'removed' ? '운영자가 지움' : p.hidden_until ? `${koreaDay(p.hidden_until)}까지 가림` : p.status === 'held' ? '운영자가 확인 중' : null

function Mine({ store, data, onOpen, onRules }) {
  const confirm = useConfirm()
  const { busy, save } = useTalkSave(store.id)
  const leave = async () => {
    if (await confirm('사장님 이야기를 그만둘까요?\n\n내 소개와 글, 댓글을 모두 지워요. 되돌릴 수 없어요.', { danger: true, confirmLabel: '그만두기' })) await save(TalkApi.leave, '그만뒀어요. 소개와 글을 모두 지웠어요.')
  }
  const remove = async (p) => {
    if (await confirm(p.title ? '이 글을 지울까요?\n\n달린 댓글도 함께 지워지고 되돌릴 수 없어요.' : '이 댓글을 지울까요?', { danger: true, confirmLabel: '지우기' })) await save(() => TalkApi.remove(p.id), '지웠어요.')
  }
  return (
    <OwnerPage title="내 글과 소개" className="tk-page" sub="내가 쓴 글과 댓글, 내 가게 소개예요">
      {data.ban && <Ban ban={data.ban} />}
      {data.me ? (
        <section className="card desk-card">
          <h2>{data.me.name}</h2>
          <p className="field-hint">{data.me.food} · {STAFF[data.me.staff]}{styleText(data.me) && <><br />{styleText(data.me)} (나만 보여요)</>}</p>
          <Button variant="soft" block onClick={() => onOpen('talk-me')}>소개 고치기</Button>
        </section>
      ) : <Intro onOpen={onOpen} />}
      <h2 className="tk-h">내 글과 댓글</h2>
      {!data.mine.length && <p className="field-hint">쓴 글이 없어요.</p>}
      {data.mine.map((p) => {
        const state = stateOf(p)
        return (
          <section key={p.id} className="card desk-card">
            <div>
              <span className="tk-tags"><span className="tk-tag">{p.title ? TOPICS[p.topic] : '댓글'}</span>{state && <span className="tk-tag warn">{state}</span>}</span>
              <h3>{p.title ?? p.body}</h3>
              <p className="field-hint">{koreaDay(p.at)}</p>
            </div>
            {state && p.reason && <p className="tk-stop soft"><strong>이유</strong>{p.reason}</p>}
            {p.appeal && <p className="field-hint">보낸 의견을 확인하고 있어요: {p.appeal}</p>}
            <div className="tk-acts">
              {!(state && !p.title) && p.status !== 'removed' && <Button size="sm" variant="soft" onClick={() => onOpen('talk-post', p.post)}>보기</Button>}
              {p.title && p.status !== 'removed' && !data.ban && <Button size="sm" variant="soft" onClick={() => onOpen('talk-form', p.id)}>고치기</Button>}
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove(p)}>지우기</Button>
              {p.can_appeal && <Appeal store={store} id={p.id} />}
            </div>
          </section>
        )
      })}
      {data.reports.length > 0 && (
        <section className="card desk-card">
          <h2>내가 한 신고</h2>
          <ul className="team-list">{data.reports.map((r) => <li key={r.id}><span><strong>{r.title}</strong><small>{r.result ?? '확인하고 있어요'}</small></span></li>)}</ul>
        </section>
      )}
      {data.blocks.length > 0 && (
        <section className="card desk-card">
          <h2>차단한 사장님</h2>
          <ul className="team-list">
            {data.blocks.map((b) => (
              <li key={b.id}><span><strong>{b.name}</strong><small>{koreaDay(b.at)}에 차단</small></span>
                <Button size="sm" variant="soft" disabled={busy} onClick={() => save(() => TalkApi.unblock(b.id), '차단을 풀었어요.')}>풀기</Button></li>
            ))}
          </ul>
        </section>
      )}
      <div className="tk-acts">
        <Button size="sm" variant="ghost" onClick={onRules}>이용 규칙</Button>
        {data.me && <Button size="sm" variant="danger-ghost" disabled={busy} onClick={leave}>사장님 이야기 그만두기</Button>}
      </div>
    </OwnerPage>
  )
}

/** view: talk, talk-post, talk-form, talk-me, talk-mine */
export default function Talk({ store, view, target, onOpen, onBack }) {
  const [rules, setRules] = useState(false)
  const { data, isLoading, isError, error, refetch } = useTalk(store.id)
  if (isLoading) return <div className="ow-loading">불러오는 중…</div>
  if (isError && !data) {
    return <div className="admin-page"><EmptyState title="불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} /></div>
  }
  const props = { store, data, onOpen, onBack, onRules: () => setRules(true) }
  let page = <Browse {...props} />
  if (view === 'talk-post' && target) page = <Post key={target} {...props} id={target} />
  if (view === 'talk-mine') page = <Mine {...props} />
  if (view === 'talk-me' || (view === 'talk-form' && !data.me)) page = <TalkMe {...props} onDone={view === 'talk-me' ? onBack : undefined} />
  else if (view === 'talk-form') page = data.ban
    ? <OwnerPage title="글쓰기" onBack={onBack}><Ban ban={data.ban} /></OwnerPage>
    : <TalkForm key={target ?? 'new'} {...props} post={data.mine.find((p) => p.id === target)} />
  return <>{page}{rules && <LegalModal doc={TALK_RULES_DOC} onClose={() => setRules(false)} />}</>
}
