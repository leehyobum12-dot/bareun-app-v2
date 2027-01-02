import { Link } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import { tr } from '@/core/i18n'
import { GUIDE_ARTICLES } from '../guideData'
import '../guide.css'

export default function GuideIndex() {
  return (
    <MobileFrame as="main" wide>
      <article className="public-document guide-document">
        <header>
          <p className="public-eyebrow"><Link to="/">{tr('바른인증식당')}</Link></p>
          <h1>{tr('식당 정보를 이해하는 가이드')}</h1>
          <p>{tr('인증 식당, 공공데이터, 나트륨 정보를 확인할 때 알아두면 좋은 내용을 안내합니다.')}</p>
        </header>
        <ul className="guide-list">
          {GUIDE_ARTICLES.map((article) => (
            <li key={article.slug}>
              <Link to={`/guide/${article.slug}`}>
                <span>{article.category}</span>
                <h2>{article.title}</h2>
                <p>{article.description}</p>
                <time dateTime={article.updatedAt}>{tr('수정 {date}', { date: article.updatedAt })}</time>
              </Link>
            </li>
          ))}
        </ul>
      </article>
    </MobileFrame>
  )
}
