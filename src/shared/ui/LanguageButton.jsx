// 언어를 바꾸는 단추(누르면 아래로 목록이 열린다), 소개 화면의 '외국인이신가요?' 칸, 마이페이지의 언어 줄
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { lang, LANGUAGES, setLanguage, tr } from '@/core/i18n'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { useToast } from './ToastProvider'
import Icon from './Icon'
import './language.css'

const current = () => LANGUAGES.find((l) => l.code === lang())
// 지금 화면의 말을 몰라도 알아보게 영어를 함께 읽어 준다
const label = () => (lang() === 'en' ? 'Change language' : `${tr('언어 바꾸기')} (Change language)`)

/** 언어를 바꾸는 일. busy는 자료를 받고 있는 언어 */
function useChange(onClose) {
  const toast = useToast()
  const [busy, setBusy] = useState(null)

  const change = async (code) => {
    if (code === lang()) return onClose()
    setBusy(code)
    try {
      await setLanguage(code) // 바뀌면 화면을 새로 그려 열린 목록도 사라진다
    } catch {
      toast.error(tr('언어를 바꾸지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'))
      setBusy(null)
    }
  }
  return { busy, change }
}

function LanguageSheet({ onClose }) {
  const sheet = useRef(null)
  const chosen = useRef(null)
  const { busy, change } = useChange(onClose)
  useModalA11y(sheet, onClose, { initialFocusRef: chosen })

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

const STEPS = { ArrowDown: 1, ArrowUp: -1 }

function LanguageOptions({ onClose }) {
  const list = useRef(null)
  const { busy, change } = useChange(onClose)
  useEffect(() => { list.current.querySelector('[aria-checked=true]')?.focus({ preventScroll: true }) }, [])

  const move = (e) => {
    const items = [...list.current.querySelectorAll('button')]
    const now = items.indexOf(document.activeElement)
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : STEPS[e.key] && (now + STEPS[e.key] + items.length) % items.length
    if (next === undefined) return
    e.preventDefault()
    items[next].focus()
  }

  return (
    <div className="lang-options" ref={list} role="menu" aria-label={label()} onKeyDown={move}>
      {LANGUAGES.map(({ code, name }) => (
        <button key={code} type="button" role="menuitemradio" tabIndex={-1} lang={code} aria-checked={code === lang()} aria-busy={busy === code}
          onClick={() => { if (!busy) change(code) }}>
          {name}{code === lang() && <Icon name="check" size={20} />}
        </button>
      ))}
    </div>
  )
}

/** full: 자리가 넉넉한 곳에서 줄인 이름 대신 언어 이름을 다 적는다 */
export default function LanguageButton({ className = '', full = false }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const button = useRef(null)
  const { code, name, short } = current()

  // 바깥을 누르거나 Esc를 누르거나 초점이 나가면 닫는다
  useEffect(() => {
    if (!open) return undefined
    const outside = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const escape = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape, true)
    }
  }, [open])

  return (
    <div className={`lang-menu ${className}`} ref={box}>
      <button type="button" ref={button} className="lang-button" onClick={() => setOpen((on) => !on)} aria-haspopup="menu" aria-expanded={open} aria-label={label()}>
        <Icon name="globe" size={18} /><span lang={code}>{full ? name : short}</span><Icon name="chevron-right" size={14} />
      </button>
      {open && <LanguageOptions onClose={() => { setOpen(false); button.current?.focus() }} />}
    </div>
  )
}

/**
 * 한국어 화면에서 외국인 손님을 부르는 칸. 언어를 누르면 바로 그 언어의 외국인 화면으로 바뀐다.
 * 한국어를 못 읽는 사람이 찾는 칸이라 영어를 함께 적고, 단추에는 그 언어의 이름을 적는다
 */
export function ForeignEntry({ className = '' }) {
  const { busy, change } = useChange(() => {})
  return (
    <section className={`foreign-entry ${className}`} aria-labelledby="foreign-entry-title">
      <h2 id="foreign-entry-title">{tr('외국인이신가요?')} <span lang="en">Visiting Korea?</span></h2>
      <div className="foreign-entry-langs">
        {LANGUAGES.filter((l) => l.code !== 'ko').map(({ code, name }) => (
          <button key={code} type="button" lang={code} aria-busy={busy === code} disabled={busy !== null} onClick={() => change(code)}>{name}</button>
        ))}
      </div>
    </section>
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
