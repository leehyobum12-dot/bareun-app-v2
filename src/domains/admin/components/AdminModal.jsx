import { useRef } from 'react'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import Icon from '@/shared/ui/Icon'

/* 관리자 화면 공용 창: Esc·바깥 클릭으로 닫기, 포커스 가두기 */
export default function AdminModal({ title, wide, onClose, children }) {
  const cardRef = useRef(null)
  useModalA11y(cardRef, onClose)
  return (
    <div className="admin-modal" onClick={onClose}>
      <div
        ref={cardRef}
        className={`admin-modal-card ${wide ? 'admin-modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="admin-modal-head">
          <strong>{title}</strong>
          <button className="admin-modal-close" onClick={onClose} aria-label="닫기"><Icon name="close" size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}
