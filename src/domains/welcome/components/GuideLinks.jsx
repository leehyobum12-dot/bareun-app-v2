// 소개 화면의 가이드 안내: 먼저 읽을 글 셋과 전체 목록. 핸드폰과 PC가 함께 쓴다
import { Link } from 'react-router-dom'
import Icon from '@/shared/ui/Icon'
import { FEATURED_GUIDES } from '@/domains/guide/featured'
import { tr } from '@/core/i18n'
import './GuideLinks.css'

export default function GuideLinks() {
  return (
    <section className="wg" aria-labelledby="wg-title">
      <h2 id="wg-title">{tr('식당 정보 가이드')}</h2>
      <ul>
        {FEATURED_GUIDES.map(({ slug, title, text }) => (
          <li key={slug}><Link to={`/guide/${slug}`}><strong>{title}</strong><span>{text}</span></Link></li>
        ))}
      </ul>
      <Link className="wg-all" to="/guide">{tr('전체 보기')}<Icon name="chevron-right" size={18} /></Link>
    </section>
  )
}
