import { useEffect, useRef } from 'react'
import Button from './Button'
import Icon from '@/shared/ui/Icon'

// 약관·면책 전문을 보여주는 공용 모달.
// doc: { title, sections: [{ heading?, paragraphs?, list? }] }
export default function LegalModal({ doc, onClose }) {
  const closeRef = useRef(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKeyDown = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  if (!doc) return null

  return (
    <div className="legal-overlay" onClick={onClose}>
      <div
        className="legal-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="legal-head">
          <h2 id="legal-title">{doc.title}</h2>
          <button
            type="button"
            ref={closeRef}
            className="legal-close"
            aria-label={`${doc.title} 닫기`}
            onClick={onClose}
          >
            <Icon name="close" size={22} />
          </button>
        </div>
        <div className="legal-body">
          {doc.sections.map((section, i) => (
            <section key={section.heading || i} className="legal-section">
              {section.heading && <h3>{section.heading}</h3>}
              {section.paragraphs?.map((p) => <p key={p}>{p}</p>)}
              {section.list && (
                <ol className="legal-list">
                  {section.list.map((item) => <li key={item}>{item}</li>)}
                </ol>
              )}
            </section>
          ))}
        </div>
        <Button size="lg" block onClick={onClose}>확인</Button>
      </div>
    </div>
  )
}
