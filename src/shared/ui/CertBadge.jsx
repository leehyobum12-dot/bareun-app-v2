// shared/ui/CertBadge.jsx
import { CERT_TOKENS, CERT_ICONS } from '@/shared/constants/cert'
import { tr } from '@/core/i18n'

/**
 * [v3.2] 배지 인증 뱃지 컴포넌트
 * 
 * Single Source of Truth: shared/constants/cert.js
 * 
 * @param {string} cert - 한글 배지 이름 (예: '식품안심업소')
 * @param {boolean} showIcon - 아이콘 표시 여부 (기본: false)
 */
export default function CertBadge({ cert, showIcon = false }) {
  const t = CERT_TOKENS[cert] ?? { 
    bg: 'var(--neutral-100)', 
    color: 'var(--ink-500)', 
    icon: '🏷️' 
  }
  
  const name = tr(cert)

  return (
    <span 
      className="cert-badge" 
      style={{ background: t.bg, color: t.color }}
      title={name}
    >
      {showIcon && <span style={{ marginRight: 4 }}>{t.icon}</span>}
      {name}
    </span>
  )
}