import { useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import Icon from '@/shared/ui/Icon'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { tr } from '@/core/i18n'

/** 휴대폰은 아래에서 올라오는 창, 넓은 화면은 가운데 창 */
export default function Sheet({ title, onClose, children }) {
  const ref = useRef(null)
  const id = useId()
  useModalA11y(ref, onClose, { initialFocusRef: ref })
  return createPortal(
    <div className="confirm-overlay fr-overlay" onClick={onClose}>
      <div className="confirm-card fr-sheet" ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2 id={id}>{title}</h2>
          <button type="button" className="legal-close" onClick={onClose} aria-label={tr('닫기')}><Icon name="close" size={22} /></button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  )
}
