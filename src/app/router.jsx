// src/app/router.jsx

import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useRouteError,
} from 'react-router-dom'
import { useAuth, MEMBER_FEATURES, featureOfPath, rememberFeature, rememberedFeature, rememberedStore } from '@/domains/auth'
import { ErrorFallback } from '@/shared/ui/ErrorBoundary'
import { AppWait, PageWait } from '@/shared/ui/loading/Loading'
import ConnectionError from '@/shared/ui/ConnectionError'
import { reportCrash } from '@/core/lib/health'
import { recordReason, startUsage } from '@/core/lib/usage'
import { FRIENDS_ENABLED, HEALTH_INPUT_ENABLED, OWNER_FEED_ENABLED, OWNER_MARKET_ENABLED, OWNER_TALK_ENABLED } from '@/core/config/env'
import { startFirstLoad } from '@/domains/restaurant/lib/storeQueries'
import { showLanguage, useLanguage } from '@/core/i18n'
import { queryClient } from '@/app/providers/QueryProvider'
import { introSeen, skipIntro } from '@/domains/welcome'
import { getOnboardingResumePath } from '@/domains/onboarding/lib/resume'

/* ── Lazy Pages ── */
const Login = lazy(() => import('@/domains/auth/pages/Login'))
const Terms = lazy(() => import('@/domains/onboarding/pages/Terms'))
const HealthStep1 = lazy(() => import('@/domains/onboarding/pages/HealthStep1'))
const HealthStep2 = lazy(() => import('@/domains/onboarding/pages/HealthStep2'))
const loadHome = () => import('@/domains/restaurant/pages/Home')
const Home = lazy(loadHome)
const loadWelcome = () => import('@/domains/welcome/pages/Welcome')
const Welcome = lazy(loadWelcome)
// 홈으로 들어온 경우 회원 정보를 기다리는 동안 홈 코드를 미리 받아 둔다.
// 처음 온 손님에게는 소개가 먼저 보이므로, 무거운 홈과 지도는 소개를 받은 다음에 받는다
if (window.location.pathname === '/' || window.location.pathname.startsWith('/r/')) {
  const introFirst = window.location.pathname === '/' && !introSeen()
  Promise.resolve(introFirst && loadWelcome()).catch(() => {}).then(loadHome).catch(() => {}) // 실패하면 화면을 그릴 때 다시 시도한다
  startFirstLoad(queryClient).catch(() => {}) // 실패하면 홈이 다시 받는다
}
const Help = lazy(() => import('@/domains/support/pages/Help'))
const HelpBot = lazy(() => import('@/domains/support/pages/HelpBot'))
const Saved = lazy(() => import('@/domains/stamps/pages/Saved'))
const Following = lazy(() => import('@/domains/feed/pages/Following'))
const Stamps = lazy(() => import('@/domains/stamps/pages/Stamps'))
const Diary = lazy(() => import('@/domains/stamps/pages/Diary'))
const Local = lazy(() => import('@/domains/local/pages/Local'))
const LocalDetail = lazy(() => import('@/domains/local/pages/LocalDetail'))
const LocalNew = lazy(() => import('@/domains/local/pages/LocalNew'))
const LocalMine = lazy(() => import('@/domains/local/pages/LocalMine'))
const Today = lazy(() => import('@/domains/picks/pages/Today'))
const GroupPick = lazy(() => import('@/domains/picks/pages/GroupPick'))
const MenuPick = lazy(() => import('@/domains/picks/pages/MenuPick'))
const MenuVote = lazy(() => import('@/domains/picks/pages/MenuVote'))
const Friends = lazy(() => import('@/domains/friends/pages/Friends'))
const Invite = lazy(() => import('@/domains/friends/pages/Invite'))
const FriendChat = lazy(() => import('@/domains/friends/pages/Chat'))
const MyPage = lazy(() => import('@/domains/account/pages/MyPage'))
const Alerts = lazy(() => import('@/domains/account/pages/Alerts'))
const OwnerDashboard = lazy(() => import('@/domains/owner/pages/OwnerDashboard'))
const AdminDashboard = lazy(() => import('@/domains/admin/pages/AdminDashboard'))
const AdminGate = lazy(() => import('@/domains/admin/components/AdminGate'))
const AdminLayout = lazy(() => import('@/domains/admin/components/AdminLayout'))
const AdminOverview = lazy(() => import('@/domains/admin/pages/AdminOverview'))
const AdminGrowth = lazy(() => import('@/domains/admin/pages/AdminGrowth'))
const AdminChat = lazy(() => import('@/domains/admin/pages/AdminChat'))
const AdminStores = lazy(() => import('@/domains/admin/pages/AdminStores'))
const AdminTodo = lazy(() => import('@/domains/admin/pages/AdminTodo'))
const AdminPlaces = lazy(() => import('@/domains/admin/pages/AdminPlaces'))
const AdminPlace = lazy(() => import('@/domains/admin/pages/AdminPlace'))
const AdminMembers = lazy(() => import('@/domains/admin/pages/AdminMembers'))
const AdminFeedback = lazy(() => import('@/domains/admin/pages/AdminFeedback'))
const AdminLocal = lazy(() => import('@/domains/admin/pages/AdminLocal'))
const AdminMarket = lazy(() => import('@/domains/admin/pages/AdminMarket'))
const AdminTalk = lazy(() => import('@/domains/admin/pages/AdminTalk'))
const AdminFriends = lazy(() => import('@/domains/admin/pages/AdminFriends'))
const AdminNotices = lazy(() => import('@/domains/admin/pages/AdminNotices'))
const AdminSecurity = lazy(() => import('@/domains/admin/pages/AdminSecurity'))
const AdminLog = lazy(() => import('@/domains/admin/pages/AdminLog'))
const AdminStatus = lazy(() => import('@/domains/admin/pages/AdminStatus'))
const AdminRisks = lazy(() => import('@/domains/admin/pages/AdminRisks'))
const AdminUsage = lazy(() => import('@/domains/admin/pages/AdminUsage'))
const AbroadPage = lazy(() => import('@/domains/foreign/pages/AbroadPage'))
const OrderCard = lazy(() => import('@/domains/foreign/pages/OrderCard'))
const AdminVisitors = lazy(() => import('@/domains/admin/pages/AdminVisitors'))
const PublicLegal = lazy(() => import('@/domains/legal/PublicLegal'))
const GuideIndex = lazy(() => import('@/domains/guide/pages/GuideIndex'))
const GuideArticle = lazy(() => import('@/domains/guide/pages/GuideArticle'))

/* ── 공통 UI ── */
/**
 * [R-2 개선] Suspense 래핑 헬퍼
 * 화면 코드를 받는 동안 그 화면과 비슷한 모양(shape)을 보여 준다.
 * 화면마다 key를 달리한다. 같으면 느린 인터넷에서 눌러도 다 받을 때까지 이전 화면이 그대로 남는다.
 */
let pages = 0
const page = (Component, shape, side) => (
  <Suspense key={`page-${pages++}`} fallback={<PageWait shape={shape} side={side} />}>
    <Component />
  </Suspense>
)
/**
 * 누구나 보는 첫 화면 (지도·목록·가게 상세)
 * - 이 기기에서 처음 연 사람 → 앱 소개 (식당 링크로 들어왔으면 건너뛴다)
 * - 로그인하지 않은 사람 → Home
 * - 가입을 마치지 않은 사람(약관·건강 정보 전) → 이어서 가입
 * - 가입이 필요한 기능을 누르고 로그인한 사람 → 그 기능
 * - admin → /admin (전체 성과)
 *
 * [우회] admin이 손님 홈을 봐야 할 때: /?guest=1
 * (AdminDashboard의 '손님 모드' 버튼이 이 경로를 사용)
 * 상세를 닫으면 주소가 '/'로 바뀌므로, 한 번 들어온 손님 모드는 홈을 떠날 때까지 기억한다.
 */
function Landing() {
  const { user, loading, loadError, retry, logout } = useAuth()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const feature = user?.onboardingCompleted ? rememberedFeature() : null
  useEffect(() => {
    if (!feature) return
    const { to, state, store: storePath } = MEMBER_FEATURES[feature]
    const store = storePath && rememberedStore()
    rememberFeature(null)
    navigate(store ? storePath + store : to, { replace: true, state })
  }, [feature, navigate])

  const guestMode = useRef(false)
  if (new URLSearchParams(search).get('guest') === '1' || pathname !== '/') {
    guestMode.current = true
  }
  if (pathname !== '/') skipIntro()
  const [, startHome] = useState(false)
  if (loading || feature) return <AppWait />
  if (loadError) return <ConnectionError onRetry={retry} onLogout={logout} />
  if (user && !user.onboardingCompleted) return <Navigate to={getOnboardingResumePath(user)} replace />

  if (user?.userType === 'admin' && !guestMode.current) {
    return <Navigate to="/admin" replace />
  }
  if (!user && !introSeen()) return <Suspense fallback={<AppWait />}><Welcome onStart={() => startHome(true)} /></Suspense>
  // 로그인 만료·로그아웃으로 사람이 바뀌면 이전 사람의 위치와 목록이 남지 않게 새로 그린다
  return (
    <Suspense fallback={<AppWait />}>
      <Home key={user?.id ?? 'guest'} />
    </Suspense>
  )
}

/* ──────────────────────────────────────────────
   Guard 0: 비로그인 전용 (로그인 페이지용)
   [R-1 수정] 이미 로그인한 사용자는 / 로 리디렉트
   ────────────────────────────────────────────── */
function RequireGuest() {
  const { user, loading, loadError, retry, logout } = useAuth()
  if (loading) return <AppWait />
  if (loadError) return <ConnectionError onRetry={retry} onLogout={logout} />
  if (user) {
    // 약관 동의 후 이탈한 사용자는 약관이 아니라 건강정보 입력부터 이어간다
    return <Navigate to={getOnboardingResumePath(user)} replace />
  }
  return <Outlet />
}

/* ──────────────────────────────────────────────
   Guard 1: 로그인 확인
   ────────────────────────────────────────────── */
function RequireAuth() {
  const { user, loading, loadError, retry, logout } = useAuth()
  const { pathname } = useLocation()
  if (loading) return <AppWait />
  if (loadError) return <ConnectionError onRetry={retry} onLogout={logout} />
  if (!user) return <Navigate to="/login" replace state={{ feature: featureOfPath(pathname) }} />
  return <Outlet />
}

/* ──────────────────────────────────────────────
   Guard 2: 온보딩 미완료 전용
   ────────────────────────────────────────────── */
function RequireOnboarding() {
  const { user, loading } = useAuth()
  if (loading) return <AppWait />
  if (user?.onboardingCompleted) return <Navigate to="/" replace />
  // 이미 약관에 동의했으면 약관 화면을 건너뛰고 건강정보 입력으로
  if (HEALTH_INPUT_ENABLED && user?.termsAgreed) return <Navigate to="/health/step1" replace />
  return <Outlet />
}

/* ──────────────────────────────────────────────
   Guard 2-b: 약관 동의 필수 (건강정보 입력·수정용)
   - 온보딩 중인 사용자: 최초 입력
   - 온보딩 완료 사용자: 마이페이지 → 건강정보 수정
   ────────────────────────────────────────────── */
function RequireTerms() {
  const { user, loading } = useAuth()
  if (loading) return <AppWait />
  if (!user?.termsAgreed) return <Navigate to="/onboarding/terms" replace />
  if (!HEALTH_INPUT_ENABLED) return <Navigate to="/mypage" replace />
  return <Outlet />
}

/* ──────────────────────────────────────────────
   Guard 3: 온보딩 완료 전용
   ────────────────────────────────────────────── */
function RequireOnboarded() {
  const { user, loading } = useAuth()
  if (loading) return <AppWait />
  if (!user?.onboardingCompleted) {
    return <Navigate to={getOnboardingResumePath(user)} replace />
  }
  return <Outlet />
}

/* ──────────────────────────────────────────────
   Guard 4: 역할 기반 접근 제어 (계층형)
   ────────────────────────────────────────────── */
const ROLE_HIERARCHY = {
  admin: ['admin', 'owner', 'member'],
  owner: ['owner', 'member'],
  member: ['member'],
}

function RequireRole({ role }) {
  const { user, loading } = useAuth()
  if (loading) return <AppWait />

  const allowed = ROLE_HIERARCHY[user?.userType] ?? []
  if (!allowed.includes(role)) return <Navigate to="/" replace />

  return <Outlet />
}

/*
 * 화면을 그리다 난 오류는 라우터가 먼저 잡아 영어로 된 기본 오류 화면을 띄운다.
 * 앱의 오류 안내 화면을 대신 보여주고 오류를 기록한다.
 */
function RouteError() {
  const error = useRouteError()
  useEffect(() => { reportCrash(error) }, [error])
  return <ErrorFallback />
}

/* ──────────────────────────────────────────────
   Router 정의
   ────────────────────────────────────────────── */
const routes = [

  /* ── 공개 라우트 (비로그인 전용) ── */
  {
    element: <RequireGuest />,
    children: [
      { path: '/login', element: page(Login) },
    ],
  },

  /*
   * ── 누구나 보는 화면 ──
   * 홈과 상세(/r/:storeId)는 같은 Home 인스턴스를 공유한다.
   * 따로 두면 상세를 열고 닫을 때마다 홈이 새로 마운트되어
   * 내 위치·지도 위치·스크롤이 사라진다.
   */
  {
    element: <Landing />,
    children: [
      { path: '/', element: null },
      { path: '/r/:storeId', element: null },
    ],
  },

  /* 앱 소개를 다시 보거나 홍보 링크로 쓰는 주소 */
  { path: '/intro', element: page(Welcome) },
  { path: '/privacy', element: page(PublicLegal, 'document') },
  { path: '/terms', element: page(PublicLegal, 'document') },
  { path: '/guide', element: page(GuideIndex, 'document') },
  { path: '/guide/:slug', element: page(GuideArticle, 'document') },

  /* 신고와 문의. 권리 침해 신고는 가입하지 않아도 할 수 있어야 한다 */
  { path: '/help', element: page(Help) },
  { path: '/help/bot', element: page(HelpBot) },

  /* 외국어로 보는 손님: 해외 한식당과 한국어 주문 카드 */
  { path: '/abroad', element: page(AbroadPage) },
  { path: '/order', element: page(OrderCard) },

  /* 동네 손맛: 인증 식당과 따로 모은 손님 추천 식당 */
  { path: '/local', element: page(Local) },
  { path: '/local/:id', element: page(LocalDetail) },

  /* 오늘 여기 어때요와 같이 고르기. 링크를 받은 사람이 로그인 없이 투표한다 */
  { path: '/today', element: page(Today) },
  { path: '/pick/:id', element: page(GroupPick) },
  { path: '/menu', element: page(MenuPick) },
  { path: '/menu/:id', element: page(MenuVote) },

  /* 친구 초대. 링크를 받은 사람이 먼저 보고 로그인한다 */
  ...(FRIENDS_ENABLED ? [{ path: '/friends/invite/:id', element: page(Invite) }] : []),

  /* ── 가입해야 쓰는 화면 (건강 정보·알림·가게 등록·관리자) ── */
  {
    element: <RequireAuth />,
    children: [

      /* 온보딩 미완료 전용 */
      {
        element: <RequireOnboarding />,
        children: [
          { path: '/onboarding/terms', element: page(Terms) },
        ],
      },

      /* 건강정보: 최초 입력(온보딩) + 수정(마이페이지) 공용 */
      {
        element: <RequireTerms />,
        children: [
          { path: '/health/step1', element: page(HealthStep1) },
          { path: '/health/step2', element: page(HealthStep2) },
        ],
      },

      /* 온보딩 완료 전용 */
      {
        element: <RequireOnboarded />,
        children: [
          { path: '/mypage', element: page(MyPage) },
          { path: '/alerts', element: page(Alerts) },
          { path: '/saved', element: page(Saved) },
          ...(OWNER_FEED_ENABLED ? [{ path: '/following', element: page(Following) }] : []),
          { path: '/stamps', element: page(Stamps, 'tiles') },
          { path: '/diary', element: page(Diary, 'month') },
          { path: '/local/new', element: page(LocalNew) },
          { path: '/local/mine', element: page(LocalMine) },
          ...(FRIENDS_ENABLED ? [{ path: '/friends', element: page(Friends) }, { path: '/friends/:room', element: page(FriendChat) }] : []),

          /*
           * [수정] /owner는 온보딩 완료 사용자 모두 접근 가능
           * - member: 가게 찾기/등록 (사장님 되기 진입점)
           * - owner:  사장님 라운지
           * 데이터 보호는 RLS가 담당
           */
          { path: '/owner', element: page(OwnerDashboard, 'rows', true) },

          /* admin 전용 (유지) */
          {
            element: <RequireRole role="admin" />,
            children: [
              {
                path: '/admin',
                element: <Suspense fallback={<AppWait />}><AdminGate><AdminLayout /></AdminGate></Suspense>,
                children: [
                  { index: true, element: <AdminOverview /> },
                  { path: 'usage', element: <AdminUsage /> },
                  { path: 'foreign', element: <AdminVisitors key="foreign" /> },
                  { path: 'domestic', element: <AdminVisitors key="domestic" korean /> },
                  { path: 'growth', element: <AdminGrowth /> },
                  { path: 'chat', element: <AdminChat /> },
                  { path: 'stores', element: <AdminStores /> },
                  { path: 'todo', element: <AdminTodo /> },
                  { path: 'places', element: <AdminPlaces /> },
                  { path: 'places/:storeId', element: <AdminPlace /> },
                  { path: 'members', element: <AdminMembers /> },
                  { path: 'feedback', element: <AdminFeedback /> },
                  { path: 'local', element: <AdminLocal /> },
                  ...(OWNER_MARKET_ENABLED ? [{ path: 'market', element: <AdminMarket /> }] : []),
                  ...(OWNER_TALK_ENABLED ? [{ path: 'talk', element: <AdminTalk /> }] : []),
                  ...(FRIENDS_ENABLED ? [{ path: 'friends', element: <AdminFriends /> }] : []),
                  { path: 'notices', element: <AdminNotices /> },
                  { path: 'log', element: <AdminLog /> },
                  { path: 'security', element: <AdminSecurity /> },
                  { path: 'risks', element: <AdminRisks /> },
                  { path: 'status', element: <AdminStatus /> },
                  { path: 'reviews', element: <AdminDashboard /> },
                ],
              },
            ],
          },
        ],
      },
    ],
  },

  /* Fallback */
  { path: '*', element: <Navigate to="/" replace /> },
]

const router = createBrowserRouter([{ errorElement: <RouteError />, children: routes }])

export default function AppRouter() {
  const language = useLanguage()
  // 이용 기록. 관리자를 빼려면 누구인지 알아야 하므로 회원 정보를 확인한 뒤에 시작한다
  const { user, loading } = useAuth()
  const who = useRef({})
  useEffect(() => {
    who.current.member = Boolean(user)
    who.current.admin = user?.userType === 'admin'
  }, [user])
  // 가입을 마치는 순간을 센다. 하려던 기능은 홈으로 가면 지워지므로 가입하는 동안 기억해 둔다
  const joining = useRef(null)
  useEffect(() => {
    if (user && !user.onboardingCompleted) joining.current = { id: user.id, feature: rememberedFeature() }
    else if (user && joining.current?.id === user.id) {
      recordReason('signup', joining.current.feature)
      joining.current = null
    }
  }, [user])
  useEffect(() => (loading ? undefined : startUsage({ router, who: who.current })), [loading])

  useEffect(() => router.subscribe(showLanguage), []) // 사장님·관리자 화면은 늘 한국어다

  // 언어를 바꾸면 모든 글자를 새로 그린다. 받아 둔 식당 자료는 그대로 쓴다
  return <RouterProvider key={language ?? 'ko'} router={router} />
}