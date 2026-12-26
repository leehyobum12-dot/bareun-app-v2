// 관리자 화면 공용 틀: 태블릿·PC는 왼쪽 사이드바, 휴대폰은 위에서 묶음을 고르고 그 안의 메뉴를 고른다
import { Suspense, useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import BrandMark from '@/shared/ui/BrandMark'
import Icon from '@/shared/ui/Icon'
import MobileFrame from '@/shared/ui/MobileFrame'
import { statusQuery, todoQuery } from '../api/admin.api'
import '../pages/admin.css'

const MENU = [
  { group: '오늘', items: [
    { to: '/admin/todo', icon: 'list-checks', name: '할 일' },
  ] },
  { group: '통계', items: [
    { to: '/admin', end: true, icon: 'dashboard', name: '전체 성과' },
    { to: '/admin/usage', icon: 'chart', name: '이용 분석' },
    { to: '/admin/growth', icon: 'user-plus', name: '가입 · 재방문' },
    { to: '/admin/chat', icon: 'message', name: 'AI 채팅 이용' },
    { to: '/admin/stores', icon: 'map-pin', name: '정보 채움률' },
  ] },
  { group: '식당', items: [
    { to: '/admin/reviews', icon: 'file-check', name: '서류 심사' },
    { to: '/admin/places', icon: 'store', name: '식당 관리' },
    { to: '/admin/local', icon: 'soup', name: '손님 추천' },
  ] },
  { group: '손님', items: [
    { to: '/admin/feedback', icon: 'flag', name: '신고 · 문의' },
    { to: '/admin/notices', icon: 'megaphone', name: '공지 · 기능' },
  ] },
  { group: '안전', items: [
    { to: '/admin/status', icon: 'activity', name: '모니터링' },
    { to: '/admin/security', icon: 'shield', name: '보안' },
    { to: '/admin/log', icon: 'history', name: '작업 기록' },
  ] },
]

const isAt = (pathname, { to, end }) => pathname === to || (!end && pathname.startsWith(`${to}/`))

export default function AdminLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const navRef = useRef(null)
  const { data: status } = useQuery(statusQuery)
  const { data: todo } = useQuery(todoQuery)
  const badges = {
    '/admin/security': [todo?.security?.n ?? 0, '확인할 변화'],
    '/admin/reviews': [todo?.reviews.n ?? 0, '대기'],
    '/admin/status': [status?.incidents.filter((i) => !i.ended_at).length ?? 0, '문제'],
    '/admin/local': [todo?.local?.n ?? 0, '대기'],
    '/admin/feedback': [todo ? todo.reports.n + todo.rights.n + todo.inquiries.n : 0, '대기'],
  }
  const waiting = (items) => items.reduce((sum, { to }) => sum + (badges[to]?.[0] ?? 0), 0)
  const here = MENU.find(({ items }) => items.some((item) => isAt(pathname, item)))?.group
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  // 휴대폰에서 지금 메뉴가 화면 밖에 있으면 보이게 옮긴다. 숫자가 늦게 붙어 자리가 밀려도 다시 맞춘다
  const shown = Object.values(badges).map(([n]) => n).join()
  useEffect(() => {
    navRef.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [pathname, shown])
  return (
    <MobileFrame wide>
      <div className="admin">
        <aside className="admin-side">
          <p className="admin-brand"><BrandMark size={32} /><span>바른인증식당<small>관리자 센터</small></span></p>
          <nav ref={navRef} className="admin-nav" aria-label="관리자 메뉴">
            <div className="admin-groups">
              {MENU.map(({ group, items }) => (
                <Link key={group} to={items[0].to} aria-current={group === here || undefined}>
                  {group}
                  {waiting(items) > 0 && <b aria-label={`확인할 것 ${waiting(items)}건`}>{waiting(items)}</b>}
                </Link>
              ))}
            </div>
            {MENU.map(({ group, items }) => (
              <div key={group} className={group === here ? 'admin-menu here' : 'admin-menu'}>
                <p>{group}</p>
                {items.map(({ to, end, icon, name }) => (
                  <NavLink key={to} to={to} end={end}>
                    <Icon name={icon} size={20} />{name}
                    {badges[to]?.[0] > 0 && <b aria-label={`${badges[to][1]} ${badges[to][0]}건`}>{badges[to][0]}</b>}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
          <button className="admin-guest" onClick={() => navigate('/?guest=1')}><Icon name="map" size={20} />손님 모드</button>
        </aside>
        <div className="admin-page">
          <Suspense fallback={<div className="ow-loading">불러오는 중…</div>}><Outlet /></Suspense>
        </div>
      </div>
    </MobileFrame>
  )
}
