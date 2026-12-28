// src/domains/owner/pages/OwnerDashboard.jsx

import { lazy, Suspense, useEffect } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import EmptyState from '@/shared/ui/EmptyState'
import { ListWait, PageWait } from '@/shared/ui/loading/Loading'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { OwnerApi } from '../api/owner.api'
import OwnerLayout from '../components/OwnerLayout'
import OwnerHome from './OwnerHome'
import StoreSearch from './StoreSearch'
import { useSupply } from '../hooks/useSupply'
import { useDesk } from '../hooks/useDesk'
import { useCalendar, useTeam } from '../hooks/useTeam'
import { OWNER_FEED_ENABLED, OWNER_MARKET_ENABLED, OWNER_TALK_ENABLED } from '@/core/config/env'
import { urgentDates } from '../lib/ownerDates'
import { todayKst } from '@/shared/utils/day'
import './owner.css'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

// 첫 화면(한눈에 보기, 가게 찾기)만 바로 받고, 나머지는 그 메뉴를 열 때 받는다
const part = (load, name) => lazy(() => load().then((all) => ({ default: all[name] })))
const StoreRegistration = lazy(() => import('./StoreRegistration'))
const MenuManager = lazy(() => import('./MenuManager'))
const StoreEdit = lazy(() => import('./StoreEdit'))
const SupplyOrder = lazy(() => import('./SupplyOrder'))
const SupplyPrices = lazy(() => import('./SupplyPrices'))
const StoreTell = lazy(() => import('./StoreTell'))
const Say = lazy(() => import('./Say'))
const Attendance = lazy(() => import('./Attendance'))
const Schedule = lazy(() => import('./Schedule'))
const Market = lazy(() => import('./Market'))
const Talk = lazy(() => import('./Talk'))
const Stock = lazy(() => import('./Stock'))
const SupportPrograms = lazy(() => import('./SupportPrograms'))
const SupplyHistory = part(() => import('./SupplyHistory'), 'SupplyHistory')
const SupplyItem = part(() => import('./SupplyHistory'), 'SupplyItem')
const OwnerDates = lazy(() => import('./OwnerDates'))
const OwnerDateForm = part(() => import('./OwnerDates'), 'OwnerDateForm')
const MenuNotes = lazy(() => import('./MenuNotes'))
const MenuNoteForm = part(() => import('./MenuNotes'), 'MenuNoteForm')
const StaffBoard = lazy(() => import('./Staff'))
const StaffForm = part(() => import('./Staff'), 'StaffForm')
const Staffer = part(() => import('./Staff'), 'Staffer')
const MoneyBoard = lazy(() => import('./Ledger'))
const LedgerEntries = part(() => import('./Ledger'), 'LedgerEntries')
const MenuBoard = part(() => import('./Boards'), 'MenuBoard')
const ShopBoard = part(() => import('./Boards'), 'ShopBoard')
const SupplyBoard = part(() => import('./Boards'), 'SupplyBoard')

export default function OwnerDashboard() {
  const confirm = useConfirm()
  const { user, refresh } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()

  /*
   * 어느 화면인지는 방문 기록(location.state)에 둔다.
   * useState로 두면 휴대폰의 뒤로 버튼이 수정·등록 화면이 아니라 라운지 전체를 빠져나간다.
   */
  const { state } = useLocation()
  const [params] = useSearchParams()
  // 알림에서 바로 여는 화면
  const linked = params.get('view')
  const nav = state ?? (OWNER_MARKET_ENABLED && linked === 'market' ? { view: 'market-mine' }
    : OWNER_FEED_ENABLED && linked === 'tell' ? { view: 'tell' }
    : OWNER_TALK_ENABLED && ['talk-mine', 'talk-post'].includes(linked) ? { view: linked, target: params.get('post') } : null)
  const open = (view, claim = null) => navigate('/owner', { state: { view, claim } })
  const openSupply = (view, target = null) => navigate('/owner', { state: { view, target } })
  const goBack = () => navigate(-1)
  const goHome = () => navigate('/owner', { replace: true })

  /*
   * [TanStack Query] 내 가게 조회
   * - 들어올 때마다 새로 조회 (승인·반려가 바로 보여야 한다)
   * - 네트워크 오류 시 2회 재시도 (retry)
   * - invalidateQueries로 선택적 갱신
   */
  const { data: store = null, isLoading: storeLoading, isError: storeError, refetch: refetchStore } = useQuery({
    queryKey: ['owner', 'my-store', user.id],
    queryFn: () => OwnerApi.getMyStore(user.id),
    staleTime: 0,
  })

  /*
   * [TanStack Query] 심사 상태 조회 (가게가 있을 때만)
   * - enabled: !!store → store 없으면 쿼리 자체를 안 날림
   */
  const { data: verification = null, isError: statusError, refetch: refetchStatus } = useQuery({
    queryKey: ['owner', 'verification-status', store?.id],
    queryFn: () => OwnerApi.getVerification(store.id, user.id),
    enabled: !!store,
    staleTime: 0,
  })
  const status = verification?.status ?? null

  // 공공데이터 가게는 반려되면 연동이 풀려 내 가게로 조회되지 않는다. 사유를 찾기 화면에서 알려 준다.
  const { data: rejected = null } = useQuery({
    queryKey: ['owner', 'rejected-claim', user.id],
    queryFn: () => OwnerApi.getRejectedClaim(user.id),
    enabled: !storeLoading && !storeError && !store,
    staleTime: 0,
  })

  const view = store
    ? (nav?.view === 'search' ? 'dashboard' : nav?.view ?? 'dashboard')
    : (nav?.view === 'registration' ? 'registration' : 'search')
  const target = nav?.target
  useEffect(() => { window.scrollTo(0, 0) }, [view, target])

  // 심사 상태를 아직 모를 때도 잠근다. 미승인 가게가 잠깐 수정 가능해지는 일을 막는다
  const locked = status !== 'approved'

  const supply = useSupply(store?.id, Boolean(store) && !locked)
  const desk = useDesk(store?.id, Boolean(store) && !locked)
  const team = useTeam(store?.id, Boolean(store) && !locked)
  const calendar = useCalendar(store?.id, Boolean(store) && !locked)

  // [F-7] 연동 취소 (pending/rejected → owner_id 해제)
  const cancel = async () => {
    if (!store) return
    const msg = status === 'rejected'
      ? '반려된 서류를 다시 제출하지 않고 연동을 완전히 취소할까요?\n\n가게 소유권이 해제되고 손님 모드로 돌아갑니다.'
      : '작성 중인 서류 제출을 포기하고 연동을 취소할까요?\n\n가게 소유권이 해제되고 손님 모드로 돌아갑니다.'
    if (!(await confirm(msg, { danger: true }))) return
    try {
      await OwnerApi.cancelClaim(store.id)
      toast.success('연동이 취소되었습니다.')
      await refresh()   // user_type 메모리 갱신
      await invalidateOwner()
    } catch (e) {
      toast.error(e.message)
    }
  }

  // [TanStack Query] owner 데이터 무효화 헬퍼
  // 손님 화면(목록·상세·지도)에도 바뀐 가게 정보가 바로 보이도록 함께 비운다
  const invalidateOwner = () => Promise.all(
    ['owner', 'restaurants', 'markers'].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
  )

  if (storeLoading) return <PageWait side />

  // 조회에 실패했을 때 '가게 없음'으로 보이면 이미 있는 가게를 또 등록하게 된다
  if (storeError && !store)
    return (
      <MobileFrame>
        <header className="ow-header"><h1>사장님 라운지</h1></header>
        <main className="ow-main">
          <EmptyState title="가게 정보를 불러오지 못했어요" description="네트워크 연결을 확인하고 다시 시도해 주세요."
            actionLabel="다시 시도" onAction={() => refetchStore()} />
        </main>
      </MobileFrame>
    )

  // [F-9] search ← 마이페이지로 (뒤로가기 갇힘 해소)
  if (view === 'search')
    return (
      <StoreSearch
        found={nav?.found}
        onFound={(found) => navigate('/owner', { state: { view: 'search', found }, replace: true })}
        onBack={() => navigate('/mypage', { replace: true })}
        rejected={rejected}
        onClaim={(s) => open('registration', s)}
        onRegister={() => open('registration')}
      />
    )

  if (view === 'registration')
    return (
      <Suspense fallback={<PageWait />}>
        <StoreRegistration
          initialData={store ?? nav?.claim ?? null}
          onBack={goBack}
          onDone={async () => { await invalidateOwner(); goHome() }}
        />
      </Suspense>
    )

  const banner = (
    <>
      {/* [F-7] pending 배너: 계속 작성 + 연동 취소 */}
      {status === 'pending' && (
        <div className="ow-banner ow-banner-warn">
          <Icon name="info" size={22} />
          <div style={{ flex: 1 }}>
            <strong>서류 심사 대기 중입니다</strong>
            <p>승인 전까지 메뉴·정보 수정이 제한됩니다. (영업일 기준 1~2일)</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <Button size="sm" style={{ flex: 1 }} onClick={() => open('registration')}>계속 작성</Button>
              <Button variant="danger-ghost" size="sm" style={{ flex: 1 }} onClick={cancel}>연동 취소</Button>
            </div>
          </div>
        </div>
      )}

      {/* [F-7] rejected 배너: 재제출 + 연동 취소 */}
      {status === 'rejected' && (
        <div className="ow-banner ow-banner-danger">
          <Icon name="alert" size={22} />
          <div style={{ flex: 1 }}>
            <strong>서류가 반려되었습니다</strong>
            {verification.reject_reason && <p className="ow-reject-reason">사유: {verification.reject_reason}</p>}
            <p>사유를 확인하고 다시 제출하거나, 연동을 취소할 수 있습니다.</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <Button size="sm" style={{ flex: 1 }} onClick={() => open('registration')}>재제출</Button>
              <Button variant="danger-ghost" size="sm" style={{ flex: 1 }} onClick={cancel}>연동 취소</Button>
            </div>
          </div>
        </div>
      )}

      {statusError && !status && (
        <div className="ow-banner ow-banner-warn">
          <Icon name="alert" size={22} />
          <div style={{ flex: 1 }}>
            <strong>심사 상태를 불러오지 못했습니다</strong>
            <p>확인될 때까지 수정이 잠겨 있습니다.</p>
            <Button size="sm" onClick={() => refetchStatus()}>다시 시도</Button>
          </div>
        </div>
      )}
    </>
  )

  const loading = <ListWait className="admin-page" />
  const checking = !status && !statusError
  const page = () => {
    if (checking) return loading

    // [F-8] store 가드
    if (view === 'menu' && !locked)
      return <MenuManager store={store} suggested={nav?.claim} onBack={goBack} onSaved={invalidateOwner} />

    // [F-8] store 가드 + [F-6] onDisconnected 원자 초기화 + refresh
    if (view === 'edit' && !locked)
      return (
        <StoreEdit
          store={store}
          onBack={goBack}
          onChanged={invalidateOwner}
          onDisconnected={async () => {
            goHome()
            await refresh()          // user_type 메모리 갱신 (owner→member)
            await invalidateOwner()  // TanStack Query 캐시 무효화
          }}
        />
      )

    // 알리기, 챙길 날짜, 메뉴 노트. 새로고침해도 다 불러온 뒤에 연다. 못 불러왔으면 첫 화면의 '다시 시도'로 간다
    if (['tell', 'dates', 'date', 'menus', 'menu-note'].includes(view) && !locked && !desk.isError) {
      if (desk.isLoading || supply.isLoading) return loading
      const date = desk.dates.find((d) => d.id === nav.target)
      const note = desk.menus.find((m) => m.id === nav.target)
      if (view === 'tell') return <StoreTell store={store} desk={desk} />
      if (view === 'date' && (date || !nav.target)) return <OwnerDateForm key={nav.target ?? 'new'} store={store} date={date} onBack={goBack} />
      if (view === 'menu-note' && (note || !nav.target))
        return <MenuNoteForm key={nav.target ?? 'new'} store={store} note={note} bought={supply.items} onBack={goBack} onUse={(name) => open('menu', name)} />
      return view.startsWith('date')
        ? <OwnerDates store={store} desk={desk} onNew={() => openSupply('date')} onEdit={(id) => openSupply('date', id)} />
        : <MenuNotes store={store} desk={desk} bought={supply.items} onNew={() => openSupply('menu-note')} onEdit={(id) => openSupply('menu-note', id)} />
    }

    // 사장님 일정과 직원 근태 달력
    if (['schedule', 'attendance'].includes(view) && !locked) {
      if (team.isLoading || calendar.isLoading || desk.isLoading) return loading
      if (team.isError || calendar.isError || desk.isError) {
        return (
          <div className="admin-page"><EmptyState title="불러오지 못했어요" description="네트워크 연결을 확인하고 다시 시도해 주세요."
            actionLabel="다시 시도" onAction={() => { team.refetch(); calendar.refetch(); desk.refetch() }} /></div>
        )
      }
      if (view === 'schedule') return <Schedule store={store} calendar={calendar} desk={desk} onDate={(id) => openSupply('date', id)} />
      return <Attendance store={store} team={team} calendar={calendar} onNew={() => openSupply('staff-edit')} />
    }

    if (OWNER_MARKET_ENABLED && view.startsWith('market') && !locked) {
      return <Market store={store} userId={user.id} view={view} target={nav.target} onOpen={openSupply} onBack={goBack} />
    }

    if (OWNER_TALK_ENABLED && view.startsWith('talk') && !locked) {
      return <Talk store={store} view={view} target={nav.target} onOpen={openSupply} onBack={goBack} />
    }

    // 지원사업. 직원 수를 함께 보여 줘 직원 기록을 다 불러온 뒤에 연다
    if (view === 'support' && !locked) {
      if (team.isLoading) return loading
      return <SupportPrograms store={store} staff={team.isError ? null : team.staff} onOpen={openSupply} />
    }

    // 직원, 재고, 가계부, 분야별 현황판. 다 불러온 뒤에 연다
    if (['say', 'supply', 'stock', 'menuboard', 'staff', 'staffer', 'staff-edit', 'money', 'ledger', 'shop'].includes(view) && !locked) {
      if (team.isLoading || supply.isLoading || desk.isLoading) return loading
      if (team.isError || supply.isError || desk.isError) {
        return (
          <div className="admin-page"><EmptyState title="불러오지 못했어요" description="네트워크 연결을 확인하고 다시 시도해 주세요."
            actionLabel="다시 시도" onAction={() => { team.refetch(); supply.refetch(); desk.refetch() }} /></div>
        )
      }
      const person = team.staff.find((p) => p.id === nav.target)
      if (view === 'say') return <Say store={store} supply={supply} team={team} />
      if (view === 'supply') return <SupplyBoard supply={supply} team={team} onOpen={openSupply} />
      if (view === 'stock') return <Stock store={store} supply={supply} team={team} onOrder={() => openSupply('order')} />
      if (view === 'menuboard') return <MenuBoard supply={supply} desk={desk} onOpen={openSupply} />
      if (view === 'shop') return <ShopBoard store={store} desk={desk} onOpen={openSupply} />
      if (view === 'money') return <MoneyBoard team={team} supply={supply} onWrite={() => openSupply('ledger')} />
      if (view === 'ledger') return <LedgerEntries store={store} team={team} />
      if (view === 'staffer' && person) return <Staffer key={person.id} store={store} person={person} team={team} onBack={goBack} onEdit={() => openSupply('staff-edit', person.id)} />
      if (view === 'staff-edit' && (person || !nav.target)) {
        return <StaffForm key={nav.target ?? 'new'} store={store} person={person} onBack={goBack}
          onSaved={(removed) => (removed ? navigate('/owner', { state: { view: 'staff' }, replace: true }) : goBack())} />
      }
      return <StaffBoard team={team} onNew={() => openSupply('staff-edit')} onOpen={(id) => openSupply('staffer', id)} />
    }

    // 발주 화면. 주소만 남기고 새로고침해도 기록을 다 불러온 뒤에 연다
    if (['order', 'orders', 'item', 'prices'].includes(view) && !locked) {
      if (supply.isLoading) return loading
      const order = supply.orders.find((o) => o.id === nav.target)
      const item = supply.items.find((i) => i.key === nav.target)
      if (view === 'order' && (order || !nav.target) && !supply.isError)
        return <SupplyOrder key={nav.target ?? 'new'} store={store} supply={supply} order={order} onBack={goBack} onDone={goBack} />
      if (view === 'item' && item) return <SupplyItem item={item} supply={supply} onBack={goBack} />
      if (view === 'prices') return <SupplyPrices supply={supply} onItem={(key) => openSupply('item', key)} />
      return (
        <SupplyHistory supply={supply} byItem={Boolean(nav.byItem)} onNew={() => openSupply('order')}
          onTab={(byItem) => navigate('/owner', { state: { view: 'orders', byItem }, replace: true })}
          onOrder={(id) => openSupply('order', id)} onItem={(key) => openSupply('item', key)} />
      )
    }
    return <OwnerHome store={store} supply={supply} desk={desk} team={team} calendar={calendar} locked={locked} banner={banner} onOpen={openSupply} />
  }

  // 지난 발주를 고치는 화면은 '발주 내역' 메뉴에 든다
  return <OwnerLayout view={view === 'order' && target ? 'orders' : view} locked={locked && !checking} urgent={urgentDates(desk.dates, todayKst()).length}>
      <Suspense key={view} fallback={loading}>{page()}</Suspense>
    </OwnerLayout>
}
