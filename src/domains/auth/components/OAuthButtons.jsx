// 카카오·구글 로그인 단추. 로그인 화면과 앱 소개 화면이 함께 쓴다
import { useState } from 'react'
import { useToast } from '@/shared/ui/ToastProvider'
import { isTranslated, tr } from '@/core/i18n'
import { AuthApi } from '../api/auth.api'
import { rememberFeature } from '../lib/memberFeature'
import './OAuthButtons.css'

// 카카오·구글 로그인 버튼에 쓰도록 각 회사가 정한 표시 (로그인 버튼 디자인 가이드)
const KAKAO_MARK = (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3.5C6.5 3.5 2 7 2 11.3c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.3.3.6.6.4l4.3-2.9c.5.1.9.1 1.4.1 5.5 0 10-3.5 10-7.8S17.5 3.5 12 3.5z" /></svg>
)
const GOOGLE_MARK = (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
)

/** feature와 storeId: 로그인한 뒤 돌아갈 기능. short: 두 단추를 나란히 놓는 좁은 자리 */
export default function OAuthButtons({ feature, storeId, short = false }) {
  const toast = useToast()
  const [pending, setPending] = useState(false)

  const login = async (provider) => {
    if (pending) return
    setPending(true)
    rememberFeature(feature, storeId)
    try {
      await AuthApi.signInWithOAuth(provider)
    } catch (e) {
      toast.error(e.message || tr('로그인 중 문제가 발생했습니다.'))
      setPending(false)
    }
  }

  const buttons = [
    { provider: 'kakao', mark: KAKAO_MARK, text: short ? tr('카카오 로그인') : tr('카카오로 시작하기') },
    { provider: 'google', mark: GOOGLE_MARK, text: short ? tr('구글 로그인') : tr('구글로 시작하기') },
  ]
  if (isTranslated()) buttons.reverse() // 외국인 손님은 카카오 계정이 드물어 구글을 먼저 놓는다

  return (
    <div className="oauth-list">
      {buttons.map(({ provider, mark, text }) => (
        <button key={provider} type="button" className={`oauth oauth-${provider}`} disabled={pending} onClick={() => login(provider)}>
          <span className="oauth-ic">{mark}</span>{pending ? tr('연결 중...') : text}
        </button>
      ))}
    </div>
  )
}
