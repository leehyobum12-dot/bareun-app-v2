import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { isUsageOff, setUsageOff } from '@/core/lib/usage'
import Button from './Button'
import Icon from '@/shared/ui/Icon'
import { isTranslated, tr, trLegal } from '@/core/i18n'

function UsageSwitch() {
  const [on, setOn] = useState(() => !isUsageOff())
  const toggle = () => {
    try { setUsageOff(on) } catch { /* 저장소를 막아 두면 원래 기록하지 않는다 */ }
    setOn(!isUsageOff())
  }
  return (
    <button type="button" className="legal-switch" role="switch" aria-checked={on} onClick={toggle}>
      <span>{tr('이용 기록 남기기')}<small>{on ? tr('서비스를 고치는 데 도움이 돼요') : tr('이 기기의 이용을 기록하지 않아요')}</small></span>
      <i aria-hidden="true" />
    </button>
  )
}

// '3. 개인정보의 …'처럼 켜 둔 기능에 따라 바뀌는 번호는 떼고 번역을 찾는다
const heading = (text) => {
  const [, no = '', name] = text.match(/^(\d+\. )?(.*)$/)
  return no + tr(name)
}

// 약관·면책 전문을 보여주는 공용 모달.
// doc: { title, sections: [{ heading?, paragraphs?, list? }], usageSwitch? }
// above: 가게 상세처럼 다른 창 안에서 열 때. body에 붙이고 그 창(1800)보다 위에 둔다
export default function LegalModal({ doc, onClose, above = false }) {
  const sheetRef = useRef(null)
  const closeRef = useRef(null)
  useModalA11y(sheetRef, onClose, { initialFocusRef: closeRef })

  if (!doc) return null

  const modal = (
    <div className={`legal-overlay${above ? ' legal-overlay--above' : ''}`} onClick={onClose}>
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
          <h2 id="legal-title">{tr(doc.title)}</h2>
          <button
            type="button"
            ref={closeRef}
            className="legal-close"
            aria-label={tr('{title} 닫기', { title: tr(doc.title) })}
            onClick={onClose}
          >
            <Icon name="close" size={22} />
          </button>
        </div>
        <div className="legal-body">
          {isTranslated() && <p className="legal-translated">{tr('번역은 참고용이며, 한국어 원문이 우선합니다.')}</p>}
          {doc.sections.map((section, i) => (
            <section key={section.heading || i} className="legal-section">
              {section.heading && <h3>{heading(section.heading)}</h3>}
              {section.paragraphs?.map((p) => <p key={p}>{trLegal(p)}</p>)}
              {section.list && (
                <ol className="legal-list">
                  {section.list.map((item) => <li key={item}>{tr(item)}</li>)}
                </ol>
              )}
            </section>
          ))}
        </div>
        {doc.usageSwitch && <UsageSwitch />}
        <Button size="lg" block onClick={onClose}>{tr('확인')}</Button>
      </div>
    </div>
  )
  return above ? createPortal(modal, document.body) : modal
}
