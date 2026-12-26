// src/domains/owner/pages/OwnerDashboard.jsx

import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import NoticeBar from '@/shared/ui/NoticeBar'
import SodiumBadge from '@/shared/ui/SodiumBadge'
import CertBadge from '@/shared/ui/CertBadge'
import { districtOf } from '@/shared/constants/region'
import { parseCerts } from '@/shared/utils/certs'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { OwnerApi } from '../api/owner.api'
import StoreSearch from './StoreSearch'
import StoreRegistration from './StoreRegistration'
import MenuManager from './MenuManager'
import StoreEdit from './StoreEdit'
import SupplyOrder from './SupplyOrder'
import { SupplyHistory, SupplyItem } from './SupplyHistory'
import SupplyPrices from './SupplyPrices'
import SupplyCard from '../components/SupplyCard'
import { useSupply } from '../hooks/useSupply'
import StoreTell from './StoreTell'
import OwnerDates, { OwnerDateForm } from './OwnerDates'
import MenuNotes, { MenuNoteForm } from './MenuNotes'
import TodayCard from '../components/TodayCard'
import DateList from '../components/DateList'
import { useDesk } from '../hooks/useDesk'
import { soonDates } from '../lib/ownerDates'
import { supplyDraft } from '../lib/drafts'
import Icon from '@/shared/ui/Icon'
import { todayKst } from '@/shared/utils/day'
import './owner.css'
import './supply.css'
import './desk.css'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

export default function OwnerDashboard() {
  const confirm = useConfirm()
  const { user, logout, refresh } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()

  /*
   * 어느 화면인지는 방문 기록(location.state)에 둔다.
   * useState로 두면 휴대폰의 뒤로 버튼이 수정·등록 화면이 아니라 라운지 전체를 빠져나간다.
   */
  const { state: nav } = useLocation()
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
  useEffect(() => { window.scrollTo(0, 0) }, [view])

  // 심사 상태를 아직 모를 때도 잠근다. 미승인 가게가 잠깐 수정 가능해지는 일을 막는다
  const locked = status !== 'approved'

  const supply = useSupply(store?.id, Boolean(store) && !locked)
  const desk = useDesk(store?.id, Boolean(store) && !locked)

  const soon = soonDates(desk.dates, todayKst())

  // [F-7] alert → toast
  const goAction = (target) => {
    if (!status) return statusError ? refetchStatus() : undefined
    if (locked) {
      toast.info(status === 'pending'
        ? '서류 심사가 진행 중입니다. 승인 후 수정할 수 있습니다.'
        : '서류가 반려되었습니다. 재제출하거나 연동을 취소할 수 있습니다.')
      return
    }
    open(target)
  }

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

  if (storeLoading) return <MobileFrame><div className="ow-loading">정보를 불러오는 중…</div></MobileFrame>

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
      <StoreRegistration
        initialData={store ?? nav?.claim ?? null}
        onBack={goBack}
        onDone={async () => { await invalidateOwner(); goHome() }}
      />
    )

  // [F-8] store 가드
  if (view === 'menu' && store)
    return <MenuManager store={store} suggested={nav?.claim} onBack={goBack} onSaved={invalidateOwner} />

  // [F-8] store 가드 + [F-6] onDisconnected 원자 초기화 + refresh
  if (view === 'edit' && store)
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
    if (desk.isLoading || supply.isLoading) return <MobileFrame><div className="ow-loading">정보를 불러오는 중…</div></MobileFrame>
    const date = desk.dates.find((d) => d.id === nav.target)
    const note = desk.menus.find((m) => m.id === nav.target)
    if (view === 'tell') return <StoreTell store={store} desk={desk} onBack={goBack} />
    if (view === 'date' && (date || !nav.target)) return <OwnerDateForm key={nav.target ?? 'new'} store={store} date={date} onBack={goBack} />
    if (view === 'menu-note' && (note || !nav.target))
      return <MenuNoteForm key={nav.target ?? 'new'} store={store} note={note} bought={supply.items} onBack={goBack} onUse={(name) => open('menu', name)} />
    return view.startsWith('date')
      ? <OwnerDates store={store} desk={desk} onBack={goBack} onNew={() => openSupply('date')} onEdit={(id) => openSupply('date', id)} />
      : <MenuNotes store={store} desk={desk} bought={supply.items} onBack={goBack} onNew={() => openSupply('menu-note')} onEdit={(id) => openSupply('menu-note', id)} />
  }

  // 발주 화면. 주소만 남기고 새로고침해도 기록을 다 불러온 뒤에 연다
  if (['order', 'orders', 'item', 'prices'].includes(view) && !locked) {
    if (supply.isLoading) return <MobileFrame><div className="ow-loading">정보를 불러오는 중…</div></MobileFrame>
    const order = supply.orders.find((o) => o.id === nav.target)
    const item = supply.items.find((i) => i.key === nav.target)
    if (view === 'order' && (order || !nav.target) && !supply.isError)
      return <SupplyOrder key={nav.target ?? 'new'} store={store} supply={supply} order={order} onBack={goBack} onDone={goBack} />
    if (view === 'item' && item) return <SupplyItem item={item} supply={supply} onBack={goBack} />
    if (view === 'prices') return <SupplyPrices supply={supply} onItem={(key) => openSupply('item', key)} onBack={goBack} />
    return (
      <SupplyHistory supply={supply} byItem={Boolean(nav.byItem)} onBack={goBack} onNew={() => openSupply('order')}
        onTab={(byItem) => navigate('/owner', { state: { view: 'orders', byItem }, replace: true })}
        onOrder={(id) => openSupply('order', id)} onItem={(key) => openSupply('item', key)} />
    )
  }

  return (
    <MobileFrame>
      <header className="ow-header">
        <h1>사장님 라운지</h1>
        <div className="ow-header-actions">
          <button className="ow-mode" onClick={() => navigate('/')}>손님 모드</button>
          <button className="ow-logout" onClick={logout}>로그아웃</button>
        </div>
      </header>
      <NoticeBar />

      {/* [F-7] pending 배너: 계속 작성 + 연동 취소 */}
      {status === 'pending' && (
        <div className="ow-banner ow-banner-warn">
          <span>⏳</span>
          <div style={{ flex: 1 }}>
            <strong>서류 심사 대기 중입니다</strong>
            <p>승인 전까지 메뉴·정보 수정이 제한됩니다. (영업일 기준 1~2일)</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <Button size="sm" style={{ flex: 1 }} onClick={() => open('registration')}>📝 계속 작성</Button>
              <Button variant="danger-ghost" size="sm" style={{ flex: 1 }} onClick={cancel}>❌ 연동 취소</Button>
            </div>
          </div>
        </div>
      )}

      {/* [F-7] rejected 배너: 재제출 + 연동 취소 */}
      {status === 'rejected' && (
        <div className="ow-banner ow-banner-danger">
          <span>🚫</span>
          <div style={{ flex: 1 }}>
            <strong>서류가 반려되었습니다</strong>
            {verification.reject_reason && <p className="ow-reject-reason">사유: {verification.reject_reason}</p>}
            <p>사유를 확인하고 다시 제출하거나, 연동을 취소할 수 있습니다.</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <Button size="sm" style={{ flex: 1 }} onClick={() => open('registration')}>🔄 재제출</Button>
              <Button variant="danger-ghost" size="sm" style={{ flex: 1 }} onClick={cancel}>❌ 연동 취소</Button>
            </div>
          </div>
        </div>
      )}

      {statusError && !status && (
        <div className="ow-banner ow-banner-warn">
          <span>📡</span>
          <div style={{ flex: 1 }}>
            <strong>심사 상태를 불러오지 못했습니다</strong>
            <p>확인될 때까지 수정이 잠겨 있습니다.</p>
            <Button size="sm" onClick={() => refetchStatus()}>다시 시도</Button>
          </div>
        </div>
      )}

      <main className="ow-main">
        <section className="reveal">
          <h2 className="ow-greet">오늘도 건강한 한 끼를<br />준비해주셔서 감사합니다, <strong>{user?.name ?? '사장'}님!</strong></h2>
          <p className="ow-greet-sub">{locked ? '승인되면 가게 관리와 발주 기록을 쓸 수 있어요.' : '오늘 할 일부터 보여 드려요.'}</p>
        </section>

        {store && !locked && (
          <>
            <TodayCard storeId={store.id} desk={desk} onTell={() => openSupply('tell')} />
            {soon.length > 0 && (
              <section className="card desk-card reveal" aria-label="곧 챙길 날짜">
                <h2>곧 챙길 날짜</h2>
                <DateList storeId={store.id} dates={soon} onEdit={(id) => openSupply('date', id)} />
              </section>
            )}
            <SupplyCard supply={supply} hasDraft={Boolean(supplyDraft.get(store.id))} onOpen={openSupply} />
          </>
        )}

        {[
          ...(locked ? [] : [
            ['장부와 일정', [['orders', 'history', '발주 내역', openSupply], ['menus', 'clipboard-list', '메뉴 노트', openSupply], ['prices', 'tag', '시세와 상품', openSupply], ['dates', 'calendar', '챙길 날짜', openSupply]]],
          ]),
          ['손님에게 보이는 것', [...(locked ? [] : [['tell', 'megaphone', '손님에게 알리기', openSupply]]), ['menu', 'soup', '메뉴·영양소 관리', goAction], ['edit', 'store', '가게 정보 수정', goAction]]],
        ].map(([title, actions]) => (
          <section key={title} className="reveal" style={{ '--d': '60ms' }} aria-label={title}>
            <h2 className="ow-group">{title}</h2>
            <div className="ow-actions">
              {actions.map(([target, icon, label, onClick]) => (
                <button key={target} className={`ow-action ${locked ? 'locked' : ''}`} onClick={() => onClick(target)}>
                  {locked ? <span aria-hidden="true">🔒</span> : <Icon name={icon} size={26} />}{label}
                </button>
              ))}
            </div>
          </section>
        ))}

        {store && (
          <article className="card ow-store reveal" style={{ '--d': '120ms' }}>
            <h2 className="ow-store-caption">{store.is_verified ? '손님에게 보이는 우리 가게' : '승인되면 손님에게 이렇게 보여요'}</h2>
            <div className="ow-store-top">
              <div className="ow-store-emoji">🍲</div>
              <div className="ow-store-body">
                <div className="ow-store-name"><h3>{store.store_name}</h3><span className="ow-store-tag">{districtOf(store) || '제주'}</span></div>
                <p className="ow-store-addr">📍 {store.road_name || `${store.si} ${store.emd}`}</p>
                <p className="ow-store-menu">{store.main_menu || '대표 메뉴를 등록해 주세요.'}</p>
              </div>
            </div>
            <div className="ow-store-foot">
              <div className="ow-store-badges">
                <SodiumBadge sodium={store.est_sodium_mg} isMeasurable={store.is_measurable} />
                {parseCerts(store.certs).map((c) => <CertBadge key={c} cert={c} />)}
              </div>
              <span className="ow-store-tag">{store.biz_type}</span>
            </div>
          </article>
        )}
      </main>
    </MobileFrame>
  )
}