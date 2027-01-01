import { Link, Navigate, useParams } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import { tr } from '@/core/i18n'
import { GUIDE_BY_SLUG } from '../guideData'
import '../guide.css'

export default function GuideArticle() {
  const { slug } = useParams()
  const article = GUIDE_BY_SLUG[slug]
  if (!article) return <Navigate to="/guide" replace />

  return (
    <MobileFrame as="main" wide>
      <article className="public-document guide-document">
        <nav className="public-breadcrumb" aria-label="현재 위치"><Link to="/">{tr('바른인증식당')}</Link><span aria-hidden="true">/</span><Link to="/guide">가이드</Link><span aria-hidden="true">/</span><span>{article.category}</span></nav>
        <header>
          <p className="public-eyebrow">{article.category}</p>
          <h1>{article.title}</h1>
          <p>{article.description}</p>
          <p className="public-dates"><time dateTime={article.publishedAt}>{tr('작성 {date}', { date: article.publishedAt })}</time><time dateTime={article.updatedAt}>{tr('수정 {date}', { date: article.updatedAt })}</time></p>
        </header>
        {article.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            {(section.paragraphs ?? []).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {section.bullets?.length > 0 && (
              <ul>
                {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
              </ul>
            )}
            {section.table && (
              <div className="guide-table-wrapper">
                <table>
                  <thead>
                    <tr>{section.table.headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr>
                  </thead>
                  <tbody>
                    {section.table.rows.map((row) => (
                      <tr key={row.join('|')}>{row.map((cell, index) => <td key={`${index}-${cell}`}>{cell}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ))}
        <section className="guide-sources" aria-labelledby="guide-sources-title">
          <h2 id="guide-sources-title">{tr('참고한 자료')}</h2>
          <ul>
            {article.sources.map(({ label, url }) => (
              <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{label}</a></li>
            ))}
          </ul>
        </section>
        {article.relatedLinks?.length > 0 && (
          <nav className="guide-related-links" aria-label="관련 가이드">
            <h2>{tr('관련 가이드')}</h2>
            <ul>
              {article.relatedLinks.map(({ label, to }) => (
                <li key={to}><Link to={to}>{label}</Link></li>
              ))}
            </ul>
          </nav>
        )}
        <p className="guide-back"><Link to="/guide">{tr('가이드 목록으로')}</Link></p>
      </article>
    </MobileFrame>
  )
}
