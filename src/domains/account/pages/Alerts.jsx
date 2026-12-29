// 알림 (/alerts): 받은 알림 목록과 이 기기의 알림 켜기·끄기
import { useNavigate } from 'react-router-dom'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import MobileFrame from '@/shared/ui/MobileFrame'
import { ListWait } from '@/shared/ui/loading/Loading'
import { usePush } from '@/shared/hooks/usePush'
import { locale, tr } from '@/core/i18n'
import { useNotifications } from '../hooks/useNotifications'
import './account.css'

export default function Alerts() {
  const navigate = useNavigate()
  const push = usePush()
  const { list, unread, isError, isLoading, refetch, read, readAll, readingAll } = useNotifications()

  const open = async (n) => {
    if (!n.is_read) await read(n.id)
    // 앱 안의 주소로만 이동한다. 다른 형식이 들어오면 오류 화면이나 바깥 사이트로 갈 수 있다
    if (/^\/(?![/\\])/.test(n.deeplink ?? '')) navigate(n.deeplink)
  }

  return (
    <MobileFrame as="main" wide>
      <div className="mp mp-alerts">
        <div className="mp-topbar">
          <button type="button" className="ow-back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/mypage'))} aria-label={tr('뒤로')}><Icon name="arrow-left" size={24} /></button>
          <h1>{tr('알림')}</h1>
        </div>

        <button type="button" className="legal-switch" role="switch" aria-checked={push.on} disabled={push.busy} onClick={push.toggle}>
          {tr('이 기기에서 알림 받기')}<i />
        </button>

        {isError && !list.length ? (
          <EmptyState title={tr('알림을 불러오지 못했어요.')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
        ) : isLoading ? (
          <ListWait className="mp-wait" />
        ) : list.length === 0 ? (
          <EmptyState title={tr('도착한 알림이 없어요.')} />
        ) : (
          <>
            {unread > 0 && (
              <div className="mp-unread">
                <p>{tr('안 읽은 알림 {n}개가 있어요.', { n: unread })}</p>
                <button type="button" onClick={readAll} disabled={readingAll}>{tr('모두 읽음')}</button>
              </div>
            )}
            <ul className="card mp-notis">
              {list.map((n) => (
                <li key={n.id}>
                  <button type="button" className={`mp-noti ${n.is_read ? 'read' : ''}`} onClick={() => open(n)}>
                    <strong>{!n.is_read && <i role="img" aria-label={tr('안 읽음')} />}{tr(n.title)}</strong>
                    <p>{tr(n.body)}</p>
                    <time dateTime={n.created_at}>{new Date(n.created_at).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })}</time>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </MobileFrame>
  )
}
