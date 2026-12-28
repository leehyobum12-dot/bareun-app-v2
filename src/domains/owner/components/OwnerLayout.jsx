// 사장님 라운지 공용 틀: 관리자 화면과 같은 메뉴와 본문
import { useNavigate } from 'react-router-dom'
import Icon from '@/shared/ui/Icon'
import MobileFrame from '@/shared/ui/MobileFrame'
import NoticeBar from '@/shared/ui/NoticeBar'
import SideNav from '@/domains/admin/components/SideNav'
import { useAuth } from '@/domains/auth'
import { OWNER_MARKET_ENABLED, OWNER_TALK_ENABLED } from '@/core/config/env'
import '@/domains/admin/pages/admin.css'
import '@/domains/admin/pages/usage.css'
import '../pages/owner.css'
import '../pages/supply.css'
import '../pages/desk.css'
import '../pages/say.css'

// 메뉴마다 그 안에서 여는 화면(within)도 같은 메뉴로 본다
const MENU = [
  { group: '오늘', items: [
    { view: 'dashboard', icon: 'dashboard', name: '한눈에 보기' },
    { view: 'say', icon: 'mic', name: '말로 적기' },
    { view: 'dates', within: ['date'], icon: 'calendar', name: '챙길 날짜' },
    { view: 'support', icon: 'file-check', name: '지원사업' },
  ] },
  { group: '개인', items: [
    { view: 'schedule', icon: 'calendar', name: '내 일정' },
  ] },
  { group: '발주', items: [
    { view: 'supply', icon: 'chart', name: '발주 현황' },
    { view: 'order', icon: 'clipboard-list', name: '발주 기록하기' },
    { view: 'orders', within: ['item'], icon: 'history', name: '발주 내역' },
    { view: 'stock', icon: 'list-checks', name: '재고' },
    { view: 'prices', icon: 'tag', name: '시세와 상품' },
  ] },
  ...(OWNER_TALK_ENABLED ? [{ group: '이웃', items: [
    { view: 'talk', within: ['talk-post', 'talk-form'], icon: 'message', name: '사장님 이야기' },
    { view: 'talk-mine', within: ['talk-me'], icon: 'user', name: '내 글과 소개' },
  ] }] : []),
  ...(OWNER_MARKET_ENABLED ? [{ group: '거래', items: [
    { view: 'market', within: ['market-post', 'market-form'], icon: 'bag', name: '가게 물건 거래' },
    { view: 'market-mine', within: ['market-info'], icon: 'message', name: '내 글과 연락' },
  ] }] : []),
  { group: '메뉴', items: [
    { view: 'menuboard', icon: 'chart', name: '메뉴 현황' },
    { view: 'menus', within: ['menu-note'], icon: 'soup', name: '메뉴 노트' },
    { view: 'menu', icon: 'utensils', name: '메뉴·영양소 관리' },
  ] },
  { group: '직원', items: [
    { view: 'staff', within: ['staffer', 'staff-edit'], icon: 'users', name: '직원 현황' },
    { view: 'attendance', icon: 'calendar', name: '근태 달력' },
  ] },
  { group: '가계부', items: [
    { view: 'money', icon: 'chart', name: '가계부 현황' },
    { view: 'ledger', icon: 'clipboard-list', name: '매출·지출 적기' },
  ] },
  { group: '가게', items: [
    { view: 'shop', icon: 'chart', name: '가게 현황' },
    { view: 'tell', icon: 'megaphone', name: '손님에게 알리기' },
    { view: 'edit', icon: 'store', name: '가게 정보 수정' },
  ] },
]

// 아래에 저장 단추가 없는 현황 화면에만 띄운다
const SAY_ON = ['dashboard', 'supply', 'menuboard', 'staff', 'money', 'shop']

/** view: 지금 화면. locked: 승인 전이라 첫 화면만 쓴다. urgent: 7일 안에 챙길 날짜 수 */
export default function OwnerLayout({ view, locked, urgent = 0, children }) {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const groups = (locked ? [{ ...MENU[0], items: MENU[0].items.slice(0, 1) }] : MENU).map(({ group, items }) => ({
    group,
    items: items.map((item) => ({
      ...item, key: item.view, to: '/owner', state: { view: item.view },
      active: item.view === view || Boolean(item.within?.includes(view)),
      badge: item.view === 'dates' ? [urgent, '곧 챙길 날짜'] : undefined,
    })),
  }))
  return (
    <MobileFrame wide>
      <div className="admin owner">
        <SideNav title="사장님 라운지" label="사장님 메뉴" groups={groups}>
          <div className="owner-out">
            <button className="admin-guest" onClick={() => navigate('/')}><Icon name="map" size={20} />손님 모드</button>
            <button className="admin-guest" onClick={logout} aria-label="로그아웃"><Icon name="log-out" size={20} /><span>로그아웃</span></button>
          </div>
        </SideNav>
        <div className="owner-body">
          <NoticeBar />
          {children}
          {!locked && SAY_ON.includes(view) && (
            <div className="say-fab-space">
              <button type="button" className="say-fab" onClick={() => navigate('/owner', { state: { view: 'say' } })}><Icon name="mic" size={22} />말로 적기</button>
            </div>
          )}
        </div>
      </div>
    </MobileFrame>
  )
}
