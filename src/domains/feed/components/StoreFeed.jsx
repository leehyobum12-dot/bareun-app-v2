// 가게 상세: 사장님 팔로우와 사장님 소식. 승인된 사장님이 없고 소식도 없으면 자리를 차지하지 않는다
import { useState } from 'react'
import Icon from '@/shared/ui/Icon'
import { storeName, tr } from '@/core/i18n'
import { useNewsPhotos, useStoreFeed } from '../hooks/useFeed'
import FollowButton from './FollowButton'
import PostCard from './PostCard'
import PostReport from './PostReport'
import './feed.css'

const FIRST = 2 // 먼저 보이는 수

export default function StoreFeed({ store, onJoin }) {
  const data = useStoreFeed(store.id)
  const [all, setAll] = useState(false)
  const [reporting, setReporting] = useState(null)
  const posts = (data?.posts ?? []).slice(0, all ? undefined : FIRST)
  const urls = useNewsPhotos(posts.flatMap((p) => p.photos))
  if (!data || (!data.owner && !data.posts.length)) return null
  const name = storeName(store.store_name)
  return (
    <section className="fd-store" aria-label={tr('사장님 소식')}>
      {data.owner && (
        <div className="fd-owner">
          <div><strong>{tr('사장님이 함께하는 가게')}</strong><small>{data.mine ? tr('내 가게예요. 손님에게는 여기에 팔로우 단추가 보여요.') : tr('팔로우하면 새 소식을 모아 볼 수 있어요.')}</small></div>
          {!data.mine && <FollowButton storeId={store.id} name={name} following={data.following} onJoin={onJoin} />}
        </div>
      )}
      {posts.length > 0 && <h2>{tr('사장님 소식')}</h2>}
      {posts.map((post) => (
        <PostCard key={post.id} post={post} urls={urls} name={name}>
          <button type="button" className="fd-report" onClick={() => setReporting(post)}><Icon name="flag" size={16} />{tr('신고')}</button>
        </PostCard>
      ))}
      {data.posts.length > posts.length && <button type="button" className="fd-more" onClick={() => setAll(true)}>{tr('소식 {n}개 더 보기', { n: data.posts.length - posts.length })}</button>}
      {reporting && <PostReport post={reporting} storeId={store.id} onClose={() => setReporting(null)} />}
    </section>
  )
}
