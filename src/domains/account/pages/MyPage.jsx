import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { DISEASE_CATEGORIES } from '@/domains/onboarding/constants'
import { BillingApi, PASS_ENABLED, PassSection, won } from '@/domains/billing'
import { AccountApi } from '../api/account.api'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { requestPushPermission, getPushState, disablePush } from '@/core/lib/push'
import { supabase } from '@/core/lib/supabase'
import Icon from '@/shared/ui/Icon'
import LegalModal from '@/shared/ui/LegalModal'
import { PRIVACY_DOC, PRIVACY_NOTICE } from '@/shared/legal/termsContent'
import './account.css'

const STAGE_LABEL = { stage1: '1단계', stage2: '2단계', grade1: '1등급', grade2: '2등급' }

const PUSH_ERROR = {
  unsupported: '이 기기나 브라우저에서는 알림을 지원하지 않습니다.',
  denied: '알림 권한이 꺼져 있습니다. 브라우저 설정에서 허용해 주세요.',
  'no-user': '로그인이 만료되었습니다. 다시 로그인해 주세요.',
}

export default function MyPage() {
  const { user, logout, refresh } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const isOwner = user?.userType === 'owner'
  const queryClient = useQueryClient()
  const [pushOn, setPushOn] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [privacyOpen, setPrivacyOpen] = useState(false)
  useEffect(() => {
    refresh?.()
    getPushState().then(s => setPushOn(s === 'on')).catch(() => {})
  }, [])

  /* [알림] 목록 조회 */
  const { data: notifications = [], isError: notiError, isLoading: notiLoading, refetch: refetchNoti } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20)
      if (error) throw error
      return data ?? []
    },
  })

  /* [알림] 클릭 → 읽음 처리 + 딥링크 이동 */
  const handleNotiClick = async (n) => {
    if (!n.is_read) {
      await supabase.from('notifications').update({ is_read: true }).eq('id', n.id)
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    }
    // 앱 안의 주소로만 이동한다. 다른 형식이 들어오면 오류 화면이나 바깥 사이트로 갈 수 있다
    if (/^\/(?![/\\])/.test(n.deeplink ?? '')) navigate(n.deeplink)
  }
  const handleTogglePush = async () => {
    if (pushBusy) return
    setPushBusy(true)
    try {
      if (pushOn) {
        await disablePush()
        setPushOn(false)
        toast.success('알림을 껐습니다.')
      } else {
        const r = await requestPushPermission()
        if (r.ok) { setPushOn(true); toast.success('알림을 켰습니다.') }
        else toast.error(PUSH_ERROR[r.reason] ?? '알림을 켜지 못했습니다. 잠시 후 다시 시도해 주세요.')
      }
    } catch (e) {
      console.error('[MyPage] 알림 설정 실패:', e)
      toast.error('알림 설정을 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setPushBusy(false)
    }
  }

  const providerBadge = (p) => {
    if (p === 'kakao') return <span className="mp-provider mp-kakao">카카오 계정 연동</span>
    if (p === 'google') return <span className="mp-provider mp-google">구글 계정 연동</span>
    return <span className="mp-provider">이메일 계정</span>
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const withdraw = async () => {
    const msg = isOwner
      ? '정말 탈퇴하시겠습니까?\n사장님으로 등록하신 모든 서류가 파기되고 가게 소유권이 초기화됩니다.\n\n이 작업은 되돌릴 수 없습니다.'
      : '정말 탈퇴하시겠습니까?\n저장된 건강 필터와 프로필이 영구 삭제됩니다.\n\n이 작업은 되돌릴 수 없습니다.'
    // 이용권이 남아 있으면 얼마를 돌려주는지 먼저 알리고, 환불을 마친 뒤에 탈퇴한다
    let pass = { ids: [], total: 0 }
    if (PASS_ENABLED) {
      try {
        pass = await BillingApi.refundable(user.id)
      } catch {
        toast.error('이용권을 확인하지 못해 탈퇴를 멈췄어요. 잠시 후 다시 시도해 주세요.')
        return
      }
    }
    const passMsg = pass.total ? `\n\n광고 제거 이용권의 남은 금액 ${won(pass.total)}을 먼저 환불한 뒤 탈퇴합니다.` : ''
    if (!window.confirm(msg + passMsg)) return

    if (!window.confirm('마지막 확인: 정말로 탈퇴하시겠습니까?')) return
    setWithdrawing(true)

    try {
      for (const id of pass.ids) await BillingApi.refund(id)
      // 탈퇴 + 완전 초기화 실행 (여기서 localStorage 삭제됨)
      await AccountApi.withdraw()

      // 플래그는 정리가 끝난 뒤에 남긴다. 정리 중 로그아웃되어 로그인 화면이 먼저 뜨는데,
      // 미리 남기면 그 화면이 안내를 띄우자마자 아래 새로고침으로 사라진다.
      sessionStorage.setItem('withdraw_complete', 'true')
      // 즉시 리다이렉트 (토스트는 Login 페이지에서 표시)
      window.location.replace('/login')
    } catch (e) {
      console.error('[MyPage] 탈퇴 실패:', e)
      toast.error(`탈퇴하지 못했습니다. ${e.message}`)
      setWithdrawing(false)
    }
  }

  return (
    <MobileFrame as="main" wide>
      <div className="mp">
      <div className="mp-topbar">
        <button className="ow-back" onClick={() => navigate('/')} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>
        <h1>마이페이지</h1>
      </div>

      {PRIVACY_NOTICE && (
        <div className="policy-notice">
          {PRIVACY_NOTICE}
          <button type="button" onClick={() => setPrivacyOpen(true)}>바뀌는 내용 보기</button>
        </div>
      )}

      <div className="mp-cols">
      <div>
      <section className="mp-profile reveal">
        <div className="mp-cover">
          {/* 알림 On/Off 토글 — 커버 오른쪽 상단 */}
          <button
            className={`mp-alarm-toggle ${pushOn ? 'on' : ''}`}
            onClick={handleTogglePush}
            disabled={pushBusy}
            aria-label={pushOn ? '알림 끄기' : '알림 켜기'}
          >
            {pushOn ? '알림 켜짐' : '알림 꺼짐'}
          </button>
        </div>
        <div className="mp-avatar">{(user?.name ?? '?').slice(0, 1)}</div>
        <div className="mp-profile-body">
          <h2>{user?.name}</h2>
          <p>{user?.email}</p>
          {providerBadge(user?.provider)}
        </div>
      </section>

      <section className="card mp-section reveal" style={{ '--d': '60ms' }}>
        <div className="mp-section-head">
          <strong><Icon name="heart" size={20} />건강 정보</strong>
          <button className="mp-edit" onClick={() => navigate('/health/step1')}>수정</button>
        </div>
        {user?.healthProfile?.diseases?.length > 0 ? (
          <div className="mp-diseases">
            {user.healthProfile.diseases.map((d) => {
              const cat = DISEASE_CATEGORIES.find((c) => c.diseases.includes(d)) ?? { name: '기타', icon: '🩺', color: 'var(--ink-500)', bg: 'var(--bg)' }
              const stage = user.healthProfile.stages?.[d]
              return (
                <div key={d} className="mp-disease" style={{ background: cat.bg }}>
                  <p style={{ color: cat.color }}>{cat.icon} {cat.name}</p>
                  <span style={{ color: cat.color, borderColor: `${cat.color}55` }}>
                    {d}{stage && stage !== 'unknown' && <small> ({STAGE_LABEL[stage] ?? stage})</small>}
                  </span>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="mp-empty">등록된 건강 정보가 없어요.</p>
        )}
      </section>

      {PASS_ENABLED && <PassSection />}

      <section className="mp-section mp-section-cta reveal" style={{ '--d': '100ms' }}>
        {isOwner ? (
          <button className="mp-cta mp-cta-dark" onClick={() => navigate('/owner')}>
            <span>사장님 라운지로 돌아가기</span><Icon name="arrow-right" size={20} />
          </button>
        ) : (
          <button className="mp-cta" onClick={() => navigate('/owner')}>
            <span>가게 등록하고 사장님 되기</span><Icon name="arrow-right" size={20} />
          </button>
        )}
      </section>

      </div>
      <div>
      {/* 알림 목록 */}
      <section className="card mp-section reveal" style={{ '--d': '130ms' }}>
        <div className="mp-section-head">
          <strong>알림</strong>
        </div>
        {notiError ? (
          <div className="mp-noti-error">
            <p className="mp-empty">알림을 불러오지 못했어요.</p>
            <button className="mp-edit" onClick={() => refetchNoti()}>다시 시도</button>
          </div>
        ) : notiLoading ? (
          <p className="mp-empty">알림을 불러오는 중이에요.</p>
        ) : notifications.length === 0 ? (
          <p className="mp-empty">도착한 알림이 없어요.</p>
        ) : (
          <div className="mp-notis">
            {notifications.map((n) => (
              <button
                key={n.id}
                className={`mp-noti ${n.is_read ? 'read' : ''}`}
                onClick={() => handleNotiClick(n)}
              >
                <strong>{n.title}</strong>
                <p>{n.body}</p>
                <em>{new Date(n.created_at).toLocaleString('ko-KR')}</em>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="mp-menu reveal" style={{ '--d': '140ms' }}>
        {[
          // TODO: 기능 준비 후 노출 (placeholder 숨김 결정, 2026-12-15)
          // { icon: '💗', title: '찜한 식당', desc: '저장한 식당 목록 보기' },
          // { icon: '💬', title: '이용 문의', desc: '불편사항 및 개선 요청' },
        ].map((m) => (
          <div key={m.title} className="mp-menu-row" onClick={m.onClick}>
            <span className="mp-menu-ic">{m.icon}</span>
            <div><strong>{m.title}</strong><small>{m.desc}</small></div>
            <Icon name="chevron-right" size={22} className="mp-menu-chev" />
          </div>
        ))}
        {/* 로그아웃 행은 기존 그대로 유지 */}
        <div
          className="mp-menu-row"
          onClick={handleLogout}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleLogout()}
          role="button"
          tabIndex={0}
          aria-label="로그아웃"
        >
                    <div><strong>로그아웃</strong><small>현재 계정에서 로그아웃합니다</small></div>
          <Icon name="chevron-right" size={22} className="mp-menu-chev" />
        </div>
      </section>

      <section className="mp-disclaimer reveal" style={{ '--d': '180ms' }}>
        <strong>의료/건강 정보 안내</strong>
        <p>본 서비스의 추천은 공공데이터 기반 일반 영양 정보이며 의학적 진단·처방을 대신할 수 없습니다. 취식 전 반드시 담당 의사와 상의하십시오.</p>
      </section>

      <div className="mp-withdraw">
        <button onClick={withdraw} disabled={withdrawing}>{withdrawing ? '탈퇴 처리 중…' : '회원 탈퇴 및 데이터 삭제'}</button>
      </div>

      </div>
      </div>

      <footer className="mp-footer">
        <button type="button" onClick={() => setPrivacyOpen(true)}>개인정보처리방침</button>
        <p>바른인증식당 v2.0 · 운영 책임자 이효범</p>
        <p>본 서비스의 식재료·영양 정보는 공공데이터 기반 추정치입니다.</p>
        <p>© 2026 바른인증식당. All rights reserved.</p>
      </footer>
      </div>
      {privacyOpen && <LegalModal doc={PRIVACY_DOC} onClose={() => setPrivacyOpen(false)} />}
    </MobileFrame>
  )
}
