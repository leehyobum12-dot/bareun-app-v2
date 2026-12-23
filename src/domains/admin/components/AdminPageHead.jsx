// 관리자 화면마다 맨 위에 놓는 제목과 새로고침
import Icon from '@/shared/ui/Icon'

export default function AdminPageHead({ title, updatedAt, onRefresh, refreshing }) {
  const time = updatedAt ? new Date(updatedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }) : null
  return (
    <header className="admin-head">
      <h1>{title}</h1>
      <button onClick={() => onRefresh()} disabled={refreshing}>
        <Icon name="refresh" size={16} />{refreshing ? '확인 중…' : '새로고침'}
        {time && !refreshing && <small>{time} 기준</small>}
      </button>
    </header>
  )
}
