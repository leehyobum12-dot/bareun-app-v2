// 언어를 바로 바꾸는 단추. 지금 화면이 한국어면 영어로, 영어면 한국어로 바꾼다
import { useState } from 'react'
import { isEnglish, setLanguage, tr } from '@/core/i18n'
import { useToast } from './ToastProvider'
import Icon from './Icon'
import './language.css'

function useSwitch() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const change = async () => {
    setBusy(true)
    try {
      await setLanguage(isEnglish() ? 'ko' : 'en') // 바뀌면 화면을 새로 그려 이 단추도 사라진다
    } catch {
      toast.error(tr('영어를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'))
      setBusy(false)
    }
  }
  return { busy, change }
}

// 읽을 수 있는 말로 찾도록 바꿀 언어로 적는다
const NEXT = {
  ko: { lang: 'en', short: 'EN', name: 'English', label: 'View in English' },
  en: { lang: 'ko', short: '한국어', name: '한국어', label: '한국어로 보기' },
}
const next = () => NEXT[isEnglish() ? 'en' : 'ko']

export default function LanguageButton({ className = '' }) {
  const { busy, change } = useSwitch()
  const { lang, short, label } = next()
  return (
    <button type="button" className={`lang-button ${className}`} lang={lang} disabled={busy} onClick={change} aria-label={label}>
      <Icon name="globe" size={18} /><span>{short}</span>
    </button>
  )
}

/** 마이페이지 목록의 한 줄 */
export function LanguageRow() {
  const { busy, change } = useSwitch()
  const { lang, name, label } = next()
  return (
    <button type="button" className="mp-menu-row" disabled={busy} onClick={change}>
      <div><strong>{tr('언어')}</strong><small lang={lang}>{label}</small></div>
      <span className="lang-row-next" lang={lang}><Icon name="globe" size={18} />{name}</span>
    </button>
  )
}
