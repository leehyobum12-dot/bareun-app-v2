// 관리자 화면 공용 머리: 제목, 새로고침, 화면 사이 이동
import { NavLink, useNavigate } from 'react-router-dom'
import '../pages/admin.css'

export default function AdminHeader({ onRefresh, refreshing }) {
  const navigate = useNavigate()
  return (
    <header className="admin-header">
      <h1>관리자 센터</h1>
      <div className="admin-header-actions">
        <button onClick={() => onRefresh()} disabled={refreshing}>{refreshing ? '확인 중…' : '새로고침'}</button>
        <button onClick={() => navigate('/?guest=1')}>손님 모드</button>
      </div>
      <nav className="admin-nav" aria-label="관리자 화면">
        <NavLink to="/admin" end>서류 심사</NavLink>
        <NavLink to="/admin/usage">이용 분석</NavLink>
      </nav>
    </header>
  )
}
