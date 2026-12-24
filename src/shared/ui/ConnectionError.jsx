// shared/ui/ConnectionError.jsx — 로그인은 되어 있는데 회원 정보를 못 불러왔을 때의 안내
import { useEffect } from 'react'
import Button from './Button'
import { Soban } from './Dish'
import MobileFrame from './MobileFrame'
import { rich, tr } from '@/core/i18n'

export default function ConnectionError({ onRetry, onLogout }) {
  // 인터넷이 다시 연결되면 누르지 않아도 이어서 불러온다
  useEffect(() => {
    window.addEventListener('online', onRetry)
    return () => window.removeEventListener('online', onRetry)
  }, [onRetry])

  return (
    <MobileFrame as="main">
      <div className="conn-error" role="alert">
        <Soban className="empty-soban" />
        <h1>{tr('연결이 원활하지 않아요')}</h1>
        <p>{rich('인터넷 연결을 확인한 뒤 다시 시도해 주세요.<br>로그인은 그대로 유지돼요.')}</p>
        <Button size="lg" block onClick={onRetry}>{tr('다시 시도')}</Button>
        <button type="button" className="conn-error-logout" onClick={onLogout}>{tr('다른 계정으로 로그인')}</button>
      </div>
    </MobileFrame>
  )
}
