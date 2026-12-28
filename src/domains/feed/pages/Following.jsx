// 팔로우한 사장님 (/following): 새로 올라온 소식과 사장님 목록. 친구(/friends)와는 다른 곳이다
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import MobileFrame from '@/shared/ui/MobileFrame'
import { ListWait } from '@/shared/ui/loading/Loading'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { dayText } from '@/shared/utils/day'
import { eventTitle, eventWhen, wonText } from '@/shared/utils/storeEvent'
import { useAuth } from '@/domains/auth'
import { placeName, storeName, tr } from '@/core/i18n'
import { FeedApi } from '../api/feed.api'
import FollowButton from '../components/FollowButton'
import PostCard from '../components/PostCard'
import PostReport from '../components/PostReport'
import { useFeedState, useFollows, useNewsPhotos } from '../hooks/useFeed'
import { postDay } from '../lib/post'
import '@/domains/stamps/components/stamps.css'
import '../components/feed.css'

function EventPost({ event: e, at }) {
  return (
    <article className="fd-post">
      <p className="fd-meta"><span>{tr('행사')}</span><small>{postDay(at)}</small></p>
      <h3>{eventTitle(e)}</h3>
      {e.price != null && <p className="fd-price">{e.regular != null && <s>{tr('평소 {price}', { price: wonText(e.regular) })}</s>}<strong>{wonText(e.price)}</strong></p>}
      <p className="fd-body">{[eventWhen(e), tr('{day}까지', { day: dayText(e.until) }), e.note].filter(Boolean).join(' · ')}</p>
    </article>
  )
}

function News({ posts }) {
  const urls = useNewsPhotos(posts.flatMap((p) => p.photos ?? []))
  const [reporting, setReporting] = useState(null)
  return (
    <div className="fd-list">
      {posts.map((post) => {
        const name = storeName(post.name)
        const head = (
          <Link className="fd-from" to={`/r/${post.store}`} state={{ fromApp: true }}>
            <span><Icon name="store" size={20} /></span><strong>{name}</strong>{post.fresh && <em>{tr('새 소식')}</em>}<Icon name="chevron-right" size={18} />
          </Link>
        )
        return post.event
          ? <div className="card fd-card" key={post.id}>{head}<EventPost event={post.event} at={post.at} /></div>
          : (
            <div className="card fd-card" key={post.id}>
              <PostCard post={post} urls={urls} name={name} head={head}>
                <button type="button" className="fd-report" onClick={() => setReporting(post)}><Icon name="flag" size={16} />{tr('신고')}</button>
              </PostCard>
            </div>
          )
      })}
      {reporting && <PostReport post={reporting} storeId={reporting.store} onClose={() => setReporting(null)} />}
    </div>
  )
}

function Stores({ stores }) {
  const confirm = useConfirm()
  return (
    <section className="card">
      <ul className="fd-stores">
        {stores.map((s) => {
          const name = storeName(s.name)
          const text = <><strong>{name}</strong><small>{[placeName(s.region), !s.open ? tr('지금은 볼 수 없는 가게예요') : s.last && tr('{day}에 새 소식', { day: postDay(s.last) })].filter(Boolean).join(' · ')}</small></>
          return (
            <li key={s.id}>
              {s.open ? <Link to={`/r/${s.id}`} state={{ fromApp: true }}>{text}</Link> : <div>{text}</div>}
              <FollowButton storeId={s.id} name={name} following onOff={() => confirm(tr('{name} 사장님 팔로우를 끊을까요?', { name }), { confirmLabel: tr('끊기') })} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function Following() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const { on, waiting } = useFeedState()
  const { data, isError, refetch } = useFollows()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'stores' ? 'stores' : 'news'

  // 소식을 열면 마이페이지의 새 소식 수를 지운다. 이 화면의 '새 소식' 표시는 다음에 열 때까지 둔다
  const unseen = tab === 'news' && data?.fresh > 0
  useEffect(() => {
    if (!unseen) return
    FeedApi.see().then(() => queryClient.setQueryData(['feed', 'mine', user.id], (old) => old && { ...old, fresh: 0 })).catch(() => {}) // 다음에 열 때 다시 한다
  }, [unseen, queryClient, user.id])

  return (
    <MobileFrame as="main" wide>
      <div className="stamps sv fd">
        <div className="stamps-top">
          <button className="ow-back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/mypage'))} aria-label={tr('뒤로')}><Icon name="arrow-left" size={24} /></button>
          <h1>{tr('팔로우한 사장님')}</h1>
        </div>
        {waiting ? (
          <ListWait className="stamps-wait" />
        ) : !on ? (
          <EmptyState title={tr('지금은 볼 수 없어요')} description={tr('사장님 소식과 팔로우를 잠시 쉬고 있어요.')} actionLabel={tr('식당 찾아보기')} onAction={() => navigate('/')} />
        ) : isError && !data ? (
          <EmptyState title={tr('팔로우한 사장님을 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
        ) : !data ? (
          <ListWait className="stamps-wait" />
        ) : !data.stores.length ? (
          <EmptyState title={tr('아직 팔로우한 사장님이 없어요')} description={tr('가게 상세에서 ‘팔로우’를 누르면 그 가게의 새 소식이 여기에 모여요.')} actionLabel={tr('식당 찾아보기')} onAction={() => navigate('/')} />
        ) : (
          <>
            <div className="sv-tabs fd-tabs" role="group" aria-label={tr('팔로우한 사장님')}>
              {[['news', tr('소식'), data.posts.length], ['stores', tr('사장님'), data.stores.length]].map(([key, name, n]) => (
                <button key={key} type="button" aria-pressed={tab === key} onClick={() => setParams({ tab: key }, { replace: true })}><span>{name}</span><b>{n}</b></button>
              ))}
            </div>
            <p className="sv-about">{tab === 'news' ? tr('최근 30일 소식을 새로 올라온 순서로 보여 드려요.') : tr('내가 팔로우한 것은 나만 볼 수 있어요. 사장님에게는 사람 수만 보여요.')}</p>
            {tab === 'stores' ? <Stores stores={data.stores} />
              : data.posts.length ? <News posts={data.posts} />
                : <EmptyState title={tr('아직 새 소식이 없어요')} description={tr('사장님이 소식을 올리면 여기에 보여 드릴게요.')} />}
          </>
        )}
      </div>
    </MobileFrame>
  )
}
