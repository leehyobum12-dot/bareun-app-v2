// 관리자 화면 공용 틀: 메뉴와 본문
import { Suspense, useEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Icon from '@/shared/ui/Icon'
import MobileFrame from '@/shared/ui/MobileFrame'
import { FRIENDS_ENABLED, OWNER_MARKET_ENABLED, OWNER_TALK_ENABLED } from '@/core/config/env'
import { statusQuery, todoQuery } from '../api/admin.api'
import SideNav from './SideNav'
import '../pages/admin.css'

const MENU = [
  { group: '오늘', items: [
    { to: '/admin/todo', icon: 'list-checks', name: '할 일' },
  ] },
  { group: '통계', items: [
    { to: '/admin', end: true, icon: 'dashboard', name: '전체 성과' },
    { to: '/admin/usage', icon: 'chart', name: '이용 분석' },
    { to: '/admin/foreign', icon: 'globe', name: '외국인 유입' },
    { to: '/admin/domestic', icon: 'users', name: '내국인 유입' },
    { to: '/admin/growth', icon: 'user-plus', name: '가입 · 재방문' },
    { to: '/admin/chat', icon: 'message', name: 'AI 채팅 이용' },
    { to: '/admin/stores', icon: 'map-pin', name: '정보 채움률' },
  ] },
  { group: '식당', items: [
    { to: '/admin/reviews', icon: 'file-check', name: '서류 심사' },
    { to: '/admin/places', icon: 'store', name: '식당 관리' },
    { to: '/admin/local', icon: 'soup', name: '손님 추천' },
    ...(OWNER_MARKET_ENABLED ? [{ to: '/admin/market', icon: 'bag', name: '가게 물건 거래' }] : []),
  ] },
  { group: '손님', items: [
    { to: '/admin/members', icon: 'users', name: '회원' },
    { to: '/admin/feedback', icon: 'flag', name: '신고 · 문의' },
    ...(OWNER_TALK_ENABLED ? [{ to: '/admin/talk', icon: 'message', name: '사장님 이야기' }] : []),
    ...(FRIENDS_ENABLED ? [{ to: '/admin/friends', icon: 'user-plus', name: '친구와 채팅' }] : []),
    { to: '/admin/notices', icon: 'megaphone', name: '공지 · 기능' },
  ] },
  { group: '안전', items: [
    { to: '/admin/risks', icon: 'alert', name: '문제 예측' },
    { to: '/admin/status', icon: 'activity', name: '모니터링' },
    { to: '/admin/security', icon: 'shield', name: '보안' },
    { to: '/admin/log', icon: 'history', name: '작업 기록' },
  ] },
]

const isAt = (pathname, { to, end }) => pathname === to || (!end && pathname.startsWith(`${to}/`))

export default function AdminLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { data: status } = useQuery(statusQuery)
  const { data: todo } = useQuery(todoQuery)
  const badges = {
    '/admin/security': [todo?.security?.n ?? 0, '확인할 변화'],
    '/admin/reviews': [todo?.reviews.n ?? 0, '대기'],
    '/admin/status': [status?.incidents.filter((i) => !i.ended_at).length ?? 0, '문제'],
    '/admin/local': [todo?.local?.n ?? 0, '대기'],
    '/admin/feedback': [todo ? todo.reports.n + todo.rights.n + todo.inquiries.n : 0, '대기'],
  }
  const groups = MENU.map(({ group, items }) => ({
    group, items: items.map((item) => ({ ...item, key: item.to, active: isAt(pathname, item), badge: badges[item.to] })),
  }))
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <MobileFrame wide>
      <div className="admin">
        <SideNav title="관리자 센터" label="관리자 메뉴" groups={groups}>
          <button className="admin-guest" onClick={() => navigate('/?guest=1')}><Icon name="map" size={20} />손님 모드</button>
        </SideNav>
        <div className="admin-page">
          <Suspense fallback={<div className="ow-loading">불러오는 중…</div>}><Outlet /></Suspense>
        </div>
      </div>
    </MobileFrame>
  )
}
