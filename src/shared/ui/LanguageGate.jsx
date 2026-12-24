// 앱을 처음 열 때 언어를 고르는 화면. 고르는 동안 뒤에서 식당과 지도를 받아 두므로 고른 뒤에는 바로 열린다
import { useEffect, useRef, useState } from 'react'
import { languageNeeded, loadEnglish, setLanguage, useLanguage } from '@/core/i18n'
import BrandMark from './BrandMark'
import Icon from './Icon'
import { Soban } from './Dish'
import './language.css'

export default function LanguageGate({ children }) {
  useLanguage()
  const open = languageNeeded()
  return (
    <>
      {/* 고르기 전에는 뒤 화면을 누르거나 읽을 수 없게 한다. React 18은 inert에 빈 글자를 주어야 한다 */}
      <div className="lang-app" inert={open ? '' : undefined}>{children}</div>
      {open && <Chooser />}
    </>
  )
}

function Chooser() {
  const first = useRef(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    first.current?.focus({ preventScroll: true })
    loadEnglish().catch(() => {}) // 실패하면 영어를 누를 때 다시 받는다
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])

  const choose = async (language) => {
    setBusy(true)
    setFailed(false)
    try {
      await setLanguage(language)
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <div className="lang-gate" role="dialog" aria-modal="true" aria-labelledby="lang-title">
      <div className="lang-hero">
        <p className="lang-brand"><BrandMark size={34} />바른인증식당</p>
        <Soban kind="soup" className="lang-soban" />
      </div>
      <div className="lang-panel">
        <h1 id="lang-title">언어를 골라 주세요<span lang="en">Choose your language</span></h1>
        <div className="lang-choices">
          <button type="button" ref={first} className="lang-choice" disabled={busy} onClick={() => choose('ko')}>
            <strong>한국어</strong><Icon name="chevron-right" size={24} />
          </button>
          <button type="button" className="lang-choice" lang="en" disabled={busy} onClick={() => choose('en')}>
            <strong>English</strong><Icon name="chevron-right" size={24} />
          </button>
        </div>
        {failed
          ? <p className="lang-note lang-failed" role="alert">영어를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.<br /><span lang="en">We couldn’t load English. Check your connection and try again.</span></p>
          : <p className="lang-note">나중에 언제든 바꿀 수 있어요<br /><span lang="en">You can change this at any time</span></p>}
      </div>
    </div>
  )
}
