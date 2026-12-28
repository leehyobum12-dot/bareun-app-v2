// 사장님 소식 한 건. children은 아래에 놓는 단추
import { tr } from '@/core/i18n'
import { POST_KINDS, postDay } from '../lib/post'
import './feed.css'

export default function PostCard({ post, urls, name, head, children }) {
  const photos = post.photos.map((path) => urls[path]).filter(Boolean)
  return (
    <article className="fd-post">
      {head}
      {photos.length > 0 && (
        <div className={`fd-photos ${photos.length > 1 ? 'many' : ''}`}>
          {photos.map((src, i) => <img key={src} src={src} alt={tr('{name} 사장님이 올린 사진 {n}', { name, n: i + 1 })} loading="lazy" />)}
        </div>
      )}
      <p className="fd-meta"><span>{tr(POST_KINDS[post.kind])}</span><small>{postDay(post.at)}</small></p>
      {/* 사장님이 쓴 글은 번역하지 않는다 */}
      <div lang="ko">{post.title && <h3>{post.title}</h3>}<p className="fd-body">{post.body}</p></div>
      {children}
    </article>
  )
}
