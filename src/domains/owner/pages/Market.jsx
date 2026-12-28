// 가게 물건 거래: 둘러보기, 글 하나, 내 글과 연락. 올리기와 정보 적기는 MarketForm.jsx
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import LegalModal from '@/shared/ui/LegalModal'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { MARKET_RULES_DOC, marketShareDoc } from '@/shared/legal/marketRules'
import { dayText } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import { MarketApi } from '../api/market.api'
import { useMarket, useMarketSave, usePhotos } from '../hooks/useMarket'
import { amSeller, CATEGORIES, citiesOf, KINDS, pickPosts, priceText, REASONS } from '../lib/market'
import { ConsentRows, MarketForm, MarketPerson } from './MarketForm'
import './market.css'

const ICONS = { cold: 'store', fire: 'activity', cook: 'utensils', table: 'clipboard-list', seat: 'users', dish: 'soup', etc: 'bag' }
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

/** 게시판의 모든 화면에 둔다. 법에서 미리 알리게 한 내용이다 */
function Notice({ onRules }) {
  return (
    <div className="mk-notice">
      <p><strong>거래는 두 사장님이 직접 해요.</strong> 바른인증식당은 거래 당사자가 아니고, 돈을 받거나 보관하지 않아요.</p>
      <button type="button" onClick={onRules}>이용 규칙과 팔면 안 되는 물건</button>
    </div>
  )
}

const tagOf = (p) => p.kind !== 'sell' ? KINDS[p.kind] : p.mark ? '표시 번호 있음 (판매자가 적음)' : CATEGORIES[p.category]

function Row({ post, url, onOpen, state }) {
  return (
    <button type="button" className="card mk-row" onClick={onOpen}>
      <span className="mk-thumb">{url ? <img src={url} alt="" loading="lazy" /> : <Icon name={ICONS[post.category]} size={32} />}</span>
      <span className="mk-info">
        <span className="mk-tag">{state ?? tagOf(post)}</span>
        <strong>{post.title}</strong>
        <b>{priceText(post)}</b>
        <small>{[post.place, koreaDay(post.at)].join(' · ')}</small>
      </span>
    </button>
  )
}

function Browse({ data, onOpen, onRules }) {
  const [kind, setKind] = useState('sell')
  const [category, setCategory] = useState('')
  const [city, setCity] = useState('')
  const cities = citiesOf(data.posts)
  const posts = pickPosts(data.posts, { kind, category, city })
  const urls = usePhotos(posts.slice(0, 60).map((p) => p.photos[0]).filter(Boolean))
  return (
    <OwnerPage title="가게 물건 거래" sub="승인된 사장님끼리 쓰는 게시판이에요">
      <Notice onRules={onRules} />
      <Chips label="글 종류" options={Object.entries(KINDS)} value={kind} onChange={setKind} />
      <Chips label="물건 종류" options={[['', '모두'], ...Object.entries(CATEGORIES)]} value={category} onChange={setCategory} />
      {cities.length > 1 && <Chips label="지역" options={[['', '모든 지역'], ...cities.map((c) => [c, c])]} value={city} onChange={setCity} />}
      <Button block onClick={() => onOpen('market-form')}><Icon name="plus" size={20} />글 올리기</Button>
      {posts.length ? (
        <div className="mk-list">{posts.map((p) => <Row key={p.id} post={p} url={urls[p.photos[0]]} onOpen={() => onOpen('market-post', p.id)} />)}</div>
      ) : <EmptyState title="아직 올라온 글이 없어요" description="쓰지 않는 물건이 있으면 먼저 올려 보세요." />}
      {data.gone.length > 0 && (
        <ul className="mk-gone">
          {data.gone.map((g) => <li key={g.id}>{koreaDay(g.at)}에 올라온 글을 {g.removed ? '이용 규칙에 따라 지웠어요.' : '확인하는 동안 가렸어요.'}</li>)}
        </ul>
      )}
    </OwnerPage>
  )
}

function Facts({ post }) {
  const rows = [
    ['종류', CATEGORIES[post.category]],
    ['산 때', post.bought],
    [post.kind === 'want' ? '필요한 물건' : '상태', post.state],
    ['고장', post.faults],
    ['가스 종류', post.gas],
    ['인증·검사 표시', post.mark && `${post.mark} (판매자가 적은 번호)`],
    ['가져가기', post.pickup],
  ].filter(([, value]) => value)
  return <dl className="mk-facts">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}

function Ask({ store, post, data, onDone, onOpen }) {
  const { busy, save } = useMarketSave(store.id)
  const [id] = useState(newId)
  const [note, setNote] = useState('')
  const [offer, setOffer] = useState('')
  const [checks, setChecks] = useState([false, false])
  const want = post.kind === 'want'
  const items = data.mine.filter((p) => p.status === 'open' && !p.hidden_until && p.kind !== 'want')
  if (want && !items.length) {
    return (
      <section className="card desk-card">
        <h2>내 물건으로 연락하기</h2>
        <p className="field-hint">구하는 사장님이 상태와 인증 표시를 먼저 볼 수 있게, 물건을 올린 다음에 골라서 연락해요.</p>
        <Button block onClick={() => onOpen('market-form')}>물건 먼저 올리기</Button>
      </section>
    )
  }
  const share = marketShareDoc(want)
  const flip = (i) => setChecks((c) => c.map((on, n) => (n === i ? !on : on)))
  const submit = async (e) => {
    e.preventDefault()
    if (await save(() => MarketApi.ask(id, store.id, { post: post.id, offer: offer || null, note: note.trim() }), '연락을 요청했어요. 상대가 받아들이면 알려 드릴게요.')) onDone()
  }
  return (
    <form className="card desk-card" onSubmit={submit}>
      <h2>연락 요청하기</h2>
      {want && <Chips label="보여 줄 내 물건" options={items.map((p) => [p.id, p.title])} value={offer} onChange={setOffer} />}
      <label><span className="label">하고 싶은 말 (선택)</span>
        <textarea className="input mk-text" maxLength={200} value={note} placeholder="예) 평일 오후에 보러 갈 수 있어요" onChange={(e) => setNote(e.target.value)} /></label>
      <label className="ow-consent-check"><input type="checkbox" checked={checks[0]} onChange={() => flip(0)} /><span>{want ? '가게에서 쓰던 물건을 팔아요' : '가게에서 쓰려고 사요'}</span></label>
      <ConsentRows doc={share} />
      <label className="ow-consent-check"><input type="checkbox" checked={checks[1]} onChange={() => flip(1)} /><span>받아들이면 상대 사장님에게 내 정보를 보여 주는 데 동의합니다</span></label>
      <Button type="submit" block disabled={busy || checks.includes(false) || (want && !offer)}>{busy ? '보내는 중…' : '연락 요청하기'}</Button>
      {!want && <p className="field-hint">판매자가 받아들이면, 거래를 약속하기 전에 판매자의 상호, 대표자, 주소, 연락처, 사업자등록번호를 볼 수 있어요.</p>}
    </form>
  )
}

function Report({ store, post, onDone }) {
  const { busy, save } = useMarketSave(store.id)
  const [id] = useState(newId)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    if (await save(() => MarketApi.report(id, store.id, { post: post.id, reason, note: note.trim() }), '신고를 보냈어요. 3영업일 안에 진행 상황을 알려 드릴게요.')) onDone()
  }
  return (
    <form className="card desk-card" onSubmit={submit}>
      <h2>신고하기</h2>
      <Chips label="신고하는 까닭" options={Object.entries(REASONS)} value={reason} onChange={setReason} />
      <label><span className="label">어떤 점이 문제인가요</span>
        <textarea className="input mk-text" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <Button type="submit" block disabled={busy || !reason || note.trim().length < 2}>{busy ? '보내는 중…' : '신고 보내기'}</Button>
      <p className="field-hint">확인하는 동안 글을 최대 30일 가릴 수 있어요. 신고한 분과 올린 사장님 모두에게 결과를 알려요. 누가 신고했는지는 알리지 않아요.</p>
    </form>
  )
}

function Post({ store, post, data, onOpen, onBack, onRules }) {
  const confirm = useConfirm()
  const { busy, save } = useMarketSave(store.id)
  const [reporting, setReporting] = useState(false)
  const urls = usePhotos(post.photos)
  const asked = data.asks.find((a) => a.sent && a.post === post.id)
  const block = async () => {
    if (await confirm('이 사장님을 차단할까요?\n\n서로의 글이 보이지 않고 연락 요청을 보낼 수 없어요. 내 글과 연락에서 풀 수 있어요.', { danger: true, confirmLabel: '차단하기' })
        && await save(() => MarketApi.block(store.id, post.id), '차단했어요.')) onBack()
  }
  let contact
  if (asked) {
    contact = (
      <section className="card desk-card">
        <h2>{{ waiting: '답을 기다리고 있어요', accepted: '연락이 이어졌어요', declined: '이번에는 거래하지 않기로 했어요' }[asked.status]}</h2>
        {asked.status !== 'declined' && <Button variant="soft" block onClick={() => onOpen('market-mine')}>내 글과 연락에서 보기</Button>}
      </section>
    )
  } else if (data.ban) contact = <Ban ban={data.ban} />
  else if (!data.me || (post.kind === 'want' && !data.me.name)) {
    contact = (
      <section className="card desk-card">
        <h2>연락하려면</h2>
        <p className="field-hint">이용 규칙을 보고, 거래에 쓸 정보를 한 번 적어 주세요.</p>
        <Button block onClick={() => onOpen('market-info')}>규칙 보고 정보 적기</Button>
      </section>
    )
  } else contact = <Ask store={store} post={post} data={data} onOpen={onOpen} onDone={() => onOpen('market-mine')} />
  return (
    <OwnerPage title={post.title} sub={`${KINDS[post.kind]} · ${post.place}`} className="mk-post" onBack={onBack}>
      {post.photos.length > 0 && (
        <div className="mk-photos">{post.photos.map((path, i) => urls[path] && <img key={path} src={urls[path]} alt={`${post.title} 사진 ${i + 1}`} />)}</div>
      )}
      <section className="card desk-card">
        <p className="mk-price">{priceText(post)}</p>
        <p className="mk-who"><Icon name="shield" size={18} />사업자 확인한 사장님 · {koreaDay(post.at)}</p>
        <Facts post={post} />
      </section>
      <section className="mk-warn">
        <h2>{post.kind === 'want' ? '팔기 전에 확인하세요' : '받기 전에 확인하세요'}</h2>
        <ul>
          <li>직접 보고, 켤 수 있는 것은 켜 본 다음에 돈을 주고받으세요.</li>
          {(post.gas || post.electric) && <li>제품에 붙은 인증·검사 표시와 글의 번호가 같은지 눈으로 확인하세요.</li>}
          {post.gas && <li>가스 기구를 떼고 다는 일은 자격이 있는 시공업체에 맡기세요.</li>}
          <li>먼저 입금하라고 재촉하면 멈추고 신고해 주세요.</li>
          <li>가격, 상태, 문제가 있을 때 돌려받는 방법을 문자로 남겨 두세요.</li>
        </ul>
      </section>
      {contact}
      <Notice onRules={onRules} />
      <div className="mk-foot">
        <Button variant="ghost" size="sm" onClick={() => setReporting(!reporting)} aria-expanded={reporting}><Icon name="flag" size={18} />신고하기</Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={block}>이 사장님 차단</Button>
      </div>
      {reporting && <Report store={store} post={post} onDone={() => setReporting(false)} />}
    </OwnerPage>
  )
}

function Ban({ ban }) {
  return (
    <section className="card desk-card">
      <h2>이용이 제한되어 있어요</h2>
      <p className="field-hint">{ban.until ? `${koreaDay(ban.until)}까지예요. ` : ''}이유: {ban.reason}</p>
      <p className="field-hint">알림을 받은 날부터 30일 안에 신고 · 문의에서 이의를 낼 수 있어요.</p>
    </section>
  )
}

const INFO = [['store', '상호'], ['name', '대표자'], ['address', '주소'], ['phone', '전화번호'], ['email', '이메일'], ['biz_no', '사업자등록번호'], ['mail_no', '통신판매업 신고번호']]
const bizText = (no) => no.replace(/^(\d{3})(\d{2})(\d{5})$/, '$1-$2-$3')

function AskItem({ store, ask }) {
  const confirm = useConfirm()
  const { busy, save } = useMarketSave(store.id)
  const [agreed, setAgreed] = useState(false)
  const selling = amSeller(ask)
  const decline = async () => {
    if (await confirm('이 연락 요청을 거절할까요?\n\n상대에게 거래하지 않기로 했다고 알려요.', { confirmLabel: '거절하기' })) await save(() => MarketApi.answer(ask.id, store.id, false), '거절했어요.')
  }
  return (
    <li className="card desk-card">
      <div>
        <span className="mk-tag">{ask.sent ? '내가 보낸 요청' : '받은 요청'} · {{ waiting: ask.sent ? '답을 기다려요' : '답해 주세요', accepted: '연락이 이어졌어요', declined: '거래하지 않아요' }[ask.status]}</span>
        <h3>{ask.title}</h3>
        <p className="field-hint">{koreaDay(ask.at)}{ask.note && ` · ${ask.note}`}</p>
      </div>
      {ask.offer && !ask.sent && <><p className="field-hint">상대가 팔고 싶은 물건: <strong>{ask.offer.title}</strong> · {priceText(ask.offer)}</p><Facts post={ask.offer} /></>}
      {ask.info && (
        <>
          <dl className="mk-facts">{INFO.filter(([key]) => ask.info[key]).map(([key, name]) => (
            <div key={key}><dt>{name}</dt><dd>{key === 'phone' ? <a href={`tel:${ask.info.phone}`}>{ask.info.phone}</a> : key === 'biz_no' ? bizText(ask.info.biz_no) : ask.info[key]}</dd></div>
          ))}</dl>
          <p className="field-hint">{selling ? '이 거래에만 쓰고, 끝나면 지워 주세요.' : '거래를 약속하기 전에 판매자 정보를 확인하세요. 이 거래에만 쓰고, 끝나면 지워 주세요.'}</p>
        </>
      )}
      {!ask.sent && ask.status === 'waiting' && (
        <>
          <ConsentRows doc={marketShareDoc(selling)} />
          <label className="ow-consent-check"><input type="checkbox" checked={agreed} onChange={() => setAgreed(!agreed)} /><span>상대 사장님에게 내 정보를 보여 주는 데 동의합니다</span></label>
          <div className="desk-buttons">
            <Button variant="ghost" disabled={busy} onClick={decline}>거절하기</Button>
            <Button disabled={busy || !agreed} onClick={() => save(() => MarketApi.answer(ask.id, store.id, true), '받아들였어요. 상대 정보를 확인하세요.')}>받아들이기</Button>
          </div>
        </>
      )}
    </li>
  )
}

function Mine({ store, data, onOpen, onRules }) {
  const confirm = useConfirm()
  const { busy, save } = useMarketSave(store.id)
  const urls = usePhotos(data.mine.map((p) => p.photos[0]).filter(Boolean))
  const end = async (post, done) => {
    if (await confirm(done ? '거래를 마쳤나요?\n\n글이 목록에서 내려가요.' : '이 글을 지울까요?\n\n목록에서 바로 내려가고, 글 기록은 법에 따라 6개월 뒤에 완전히 지워요.', { danger: !done, confirmLabel: done ? '거래 완료' : '지우기' })) {
      await save(() => MarketApi.endPost(post.id, done), done ? '거래 완료로 바꿨어요.' : '글을 지웠어요.')
    }
  }
  return (
    <OwnerPage title="내 글과 연락" className="mk-post" sub="내가 올린 글과 주고받은 연락이에요">
      {data.ban && <Ban ban={data.ban} />}
      <h2 className="mk-h">연락</h2>
      {data.asks.length ? <ul className="mk-asks">{data.asks.map((a) => <AskItem key={a.id} store={store} ask={a} />)}</ul>
        : <p className="field-hint">주고받은 연락이 없어요.</p>}
      <h2 className="mk-h">내 글</h2>
      {!data.mine.length && <p className="field-hint">올린 글이 없어요.</p>}
      {data.mine.map((p) => {
        const live = p.status === 'open' && !p.hidden_until
        const state = p.status === 'done' ? '거래 완료' : p.status === 'removed' ? '관리자가 지움' : p.hidden_until ? `${koreaDay(p.hidden_until)}까지 가림` : KINDS[p.kind]
        return (
          <div key={p.id} className="mk-mine">
            <Row post={p} url={urls[p.photos[0]]} state={state} onOpen={() => live && onOpen('market-form', p.id)} />
            {!live && p.reason && <p className="field-hint">이유: {p.reason} 알림을 받은 날부터 30일 안에 신고 · 문의에서 이의를 낼 수 있어요.</p>}
            {p.status === 'open' && (
              <div className="desk-buttons">
                {live && <Button size="sm" variant="soft" onClick={() => onOpen('market-form', p.id)}>고치기</Button>}
                {live && <Button size="sm" variant="soft" disabled={busy} onClick={() => end(p, true)}>거래 완료</Button>}
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => end(p, false)}>지우기</Button>
              </div>
            )}
          </div>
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
              <li key={b.id}><span><strong>{b.place} 사장님</strong><small>{koreaDay(b.at)}에 차단</small></span>
                <Button size="sm" variant="soft" disabled={busy} onClick={() => save(() => MarketApi.unblock(b.id), '차단을 풀었어요.')}>풀기</Button></li>
            ))}
          </ul>
        </section>
      )}
      <Button variant="ghost" block onClick={() => onOpen('market-info')}>거래에 쓰는 내 정보</Button>
      <Notice onRules={onRules} />
    </OwnerPage>
  )
}

/** view: market, market-post, market-form, market-info, market-mine */
export default function Market({ store, userId, view, target, onOpen, onBack }) {
  const [rules, setRules] = useState(false)
  const { data, isLoading, isError, error, refetch } = useMarket(store.id)
  if (isLoading) return <div className="ow-loading">불러오는 중…</div>
  if (isError && !data) {
    return <div className="admin-page"><EmptyState title="불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} /></div>
  }
  const props = { store, data, onOpen, onBack, onRules: () => setRules(true) }
  const post = data.posts.find((p) => p.id === target)
  let page = <Browse {...props} />
  if (view === 'market-post' && post) page = <Post key={target} {...props} post={post} />
  if (view === 'market-mine') page = <Mine {...props} />
  if (view === 'market-info' || (view === 'market-form' && !data.me)) page = <MarketPerson {...props} onDone={view === 'market-info' ? onBack : undefined} />
  else if (view === 'market-form') page = data.ban
    ? <OwnerPage title="글 올리기" onBack={onBack}><Ban ban={data.ban} /></OwnerPage>
    : <MarketForm key={target ?? 'new'} {...props} userId={userId} post={data.mine.find((p) => p.id === target)} />
  return <>{page}{rules && <LegalModal doc={MARKET_RULES_DOC} onClose={() => setRules(false)} />}</>
}
