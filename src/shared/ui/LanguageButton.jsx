// 언어를 바꾸는 단추와, 누르면 열리는 언어 고르기 창
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { lang, LANGUAGES, setLanguage, tr } from '@/core/i18n'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { useToast } from './ToastProvider'
import Icon from './Icon'
import './language.css'

const current = () => LANGUAGES.find((l) => l.code === lang())
// 지금 화면의 말을 몰라도 알아보게 영어를 함께 읽어 준다
const label = () => (lang() === 'en' ? 'Change language' : `${tr('언어 바꾸기')} (Change language)`)

function LanguageSheet({ onClose }) {
  const toast = useToast()
  const sheet = useRef(null)
  const chosen = useRef(null)
  const [busy, setBusy] = useState(null)
  useModalA11y(sheet, onClose, { initialFocusRef: chosen })

  const change = async (code) => {
    if (code === lang()) return onClose()
    setBusy(code)
    try {
      await setLanguage(code) // 바뀌면 화면을 새로 그려 이 창도 사라진다
    } catch {
      toast.error(tr('언어를 바꾸지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'))
      setBusy(null)
    }
  }

  return createPortal(
    <div className="legal-overlay" onClick={onClose}>
      <div className="legal-sheet lang-sheet" ref={sheet} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="lang-sheet-title" onClick={(e) => e.stopPropagation()}>
        <div className="legal-head">
          <h2 id="lang-sheet-title">{tr('언어')}{lang() !== 'en' && <span lang="en"> Language</span>}</h2>
          <button type="button" className="legal-close" aria-label={tr('닫기')} onClick={onClose}><Icon name="close" size={22} /></button>
        </div>
        <ul className="lang-list">
          {LANGUAGES.map(({ code, name }) => {
            const on = code === lang()
            return (
              <li key={code}>
                <button type="button" ref={on ? chosen : null} lang={code} aria-pressed={on} aria-busy={busy === code} disabled={busy !== null} onClick={() => change(code)}>
                  {name}{on && <Icon name="check" size={22} />}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>,
    document.body,
  )
}

export default function LanguageButton({ className = '' }) {
  const [open, setOpen] = useState(false)
  const { code, short } = current()
  return (
    <>
      <button type="button" className={`lang-button ${className}`} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={label()}>
        <Icon name="globe" size={18} /><span lang={code}>{short}</span>
      </button>
      {open && <LanguageSheet onClose={() => setOpen(false)} />}
    </>
  )
}

/** 마이페이지 목록의 한 줄 */
export function LanguageRow() {
  const [open, setOpen] = useState(false)
  const { code, name } = current()
  return (
    <>
      <button type="button" className="mp-menu-row" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Icon name="globe" size={22} />
        <strong>{tr('언어')}{lang() !== 'en' && <span lang="en"> Language</span>}</strong>
        <span className="lang-row-next" lang={code}>{name}</span>
        <Icon name="chevron-right" size={20} className="mp-menu-chev" />
      </button>
      {open && <LanguageSheet onClose={() => setOpen(false)} />}
    </>
  )
}
