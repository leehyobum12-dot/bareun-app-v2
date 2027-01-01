import { Link, useLocation } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import { PRIVACY_DOC, SERVICE_TERMS_DOC } from '@/shared/legal/termsContent'
import { tr, trLegal } from '@/core/i18n'
import './publicLegal.css'

function LegalDocument({ doc }) {
  return (
    <article className="public-document">
      <header><p className="public-eyebrow"><Link to="/">{tr('바른인증식당')}</Link></p><h1>{tr(doc.title)}</h1></header>
      {doc.sections.map((section, index) => (
        <section key={section.heading || index}>
          {section.heading && <h2>{trLegal(section.heading.replace(/^\d+\. /, ''))}</h2>}
          {section.paragraphs?.map((paragraph) => <p key={paragraph}>{trLegal(paragraph)}</p>)}
          {section.list && <ul>{section.list.map((item) => <li key={item}>{trLegal(item)}</li>)}</ul>}
        </section>
      ))}
    </article>
  )
}

export default function PublicLegal() {
  const { pathname } = useLocation()
  return <MobileFrame as="main" wide><LegalDocument doc={pathname === '/privacy' ? PRIVACY_DOC : SERVICE_TERMS_DOC} /></MobileFrame>
}
