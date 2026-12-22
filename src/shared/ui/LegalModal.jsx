import { useRef, useState } from 'react'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { isUsageOff, setUsageOff } from '@/core/lib/usage'
import Button from './Button'
import Icon from '@/shared/ui/Icon'

function UsageSwitch() {
  const [on, setOn] = useState(() => !isUsageOff())
  const toggle = () => {
    try { setUsageOff(on) } catch { /* 저장소를 막아 두면 원래 기록하지 않는다 */ }
    setOn(!isUsageOff())
  }
  return (
    <button type="button" className="legal-switch" role="switch" aria-checked={on} onClick={toggle}>
      <span>이용 기록 남기기<small>{on ? '서비스를 고치는 데 도움이 돼요' : '이 기기의 이용을 기록하지 않아요'}</small></span>
      <i aria-hidden="true" />
    </button>
  )
}

// 약관·면책 전문을 보여주는 공용 모달.
// doc: { title, sections: [{ heading?, paragraphs?, list? }], usageSwitch? }
export default function LegalModal({ doc, onClose }) {
  const sheetRef = useRef(null)
  const closeRef = useRef(null)
  useModalA11y(sheetRef, onClose, { initialFocusRef: closeRef })

  if (!doc) return null

  return (
    <div className="legal-overlay" onClick={onClose}>
      <div
        className="legal-sheet"
        ref={sheetRef}
        tabIndex={-1}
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
        {doc.usageSwitch && <UsageSwitch />}
        <Button size="lg" block onClick={onClose}>확인</Button>
      </div>
    </div>
  )
}
