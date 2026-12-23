import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { DISEASE_CATEGORIES } from '@/domains/onboarding/constants'
import { AccountApi } from '../api/account.api'
import { OnboardingApi } from '@/domains/onboarding/api/onboarding.api'
import { HEALTH_INPUT_ENABLED } from '@/core/config/env'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { usePush } from '@/shared/hooks/usePush'
import { supabase } from '@/core/lib/supabase'
import Icon from '@/shared/ui/Icon'
import { useStamps } from '@/domains/stamps/hooks/useStamps'
import { gradeOf } from '@/domains/stamps/lib/stamps'
import LegalModal from '@/shared/ui/LegalModal'
import { PRIVACY_DOC, PRIVACY_NOTICE } from '@/shared/legal/termsContent'
import { DATA_SOURCES_DOC } from '@/shared/legal/dataSources'
import './account.css'
import './account.mobile.css'

const STAGE_LABEL = { stage1: '1단계', stage2: '2단계', grade1: '1등급', grade2: '2등급' }

export default function MyPage() {
  const { user, logout, refresh } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const isOwner = user?.userType === 'owner'
  const queryClient = useQueryClient()
  const push = usePush()
  const { data: stamps } = useStamps()
  const grade = stamps && gradeOf(stamps)
  const [withdrawing, setWithdrawing] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [openDoc, setOpenDoc] = useState(null)
  useEffect(() => {
    refresh?.()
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

  const providerBadge = (p) => {
    if (p === 'kakao') return <span className="mp-provider mp-kakao">카카오 계정 연동</span>
    if (p === 'google') return <span className="mp-provider mp-google">구글 계정 연동</span>
    return <span className="mp-provider">이메일 계정</span>
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  /* 건강 정보를 새로 받지 않는 동안에도 전에 넣은 것은 언제든 지울 수 있어야 한다 */
  const clearHealth = async () => {
    if (!window.confirm('저장된 건강 정보를 모두 지울까요?\n지금은 다시 넣을 수 없어요.')) return
    setClearing(true)
    try {
      await OnboardingApi.saveHealthProfile(user.id, { diseases: [], stages: {} })
      if (await refresh()) toast.success('건강 정보를 지웠어요.')
    } catch (e) { toast.error(e.message) }
    finally { setClearing(false) }
  }

  const withdraw = async () => {
    const msg = isOwner
      ? '정말 탈퇴하시겠습니까?\n사장님으로 등록하신 모든 서류가 파기되고 가게 소유권이 초기화됩니다.\n\n이 작업은 되돌릴 수 없습니다.'
      : '정말 탈퇴하시겠습니까?\n저장된 정보와 프로필이 영구 삭제됩니다.\n\n이 작업은 되돌릴 수 없습니다.'
    if (!window.confirm(msg)) return

    if (!window.confirm('마지막 확인: 정말로 탈퇴하시겠습니까?')) return
    setWithdrawing(true)

    try {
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
          <button type="button" onClick={() => setOpenDoc(PRIVACY_DOC)}>바뀌는 내용 보기</button>
        </div>
      )}

      <div className="mp-cols">
      <div>
      <section className="mp-profile reveal">
        <div className="mp-cover">
          {/* 알림 On/Off 토글 — 커버 오른쪽 상단 */}
          <button
            className={`mp-alarm-toggle ${push.on ? 'on' : ''}`}
            onClick={push.toggle}
            disabled={push.busy}
            aria-label={push.on ? '알림 끄기' : '알림 켜기'}
          >
            {push.on ? '알림 켜짐' : '알림 꺼짐'}
          </button>
        </div>
        <div className="mp-avatar">{(user?.name ?? '?').slice(0, 1)}</div>
        <div className="mp-profile-body">
          <h2>{user?.name}</h2>
          <p>{user?.email}</p>
          {providerBadge(user?.provider)}
        </div>
      </section>

      {(HEALTH_INPUT_ENABLED || user?.healthProfile?.diseases?.length > 0) && (
      <section className="card mp-section reveal" style={{ '--d': '60ms' }}>
        <div className="mp-section-head">
          <strong><Icon name="heart" size={20} />건강 정보</strong>
          {HEALTH_INPUT_ENABLED
            ? <button className="mp-edit" onClick={() => navigate('/health/step1')}>수정</button>
            : <button className="mp-edit" onClick={clearHealth} disabled={clearing}>{clearing ? '지우는 중…' : '지우기'}</button>}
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
      )}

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
        <button type="button" className="mp-menu-row" onClick={() => navigate('/stamps')}>
          <div><strong>내 밥도장</strong><small>{grade?.now ? `${grade.now.name}${grade.next ? ` · ${grade.next.name}까지 ${grade.left}점` : ''}` : '저장한 식당과 다녀온 기록을 봅니다'}</small></div>
          <Icon name="chevron-right" size={22} className="mp-menu-chev" />
        </button>
        <button type="button" className="mp-menu-row" onClick={() => navigate('/local/mine')}>
          <div><strong>내가 추천한 식당</strong><small>동네 손맛에 추천한 식당이 어디까지 왔는지 봅니다</small></div>
          <Icon name="chevron-right" size={22} className="mp-menu-chev" />
        </button>
        <button type="button" className="mp-menu-row" onClick={() => navigate('/help')}>
          <div><strong>신고 · 문의</strong><small>궁금한 점을 묻고 답변을 확인합니다</small></div>
          <Icon name="chevron-right" size={22} className="mp-menu-chev" />
        </button>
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
        <button type="button" onClick={() => setOpenDoc(PRIVACY_DOC)}>개인정보처리방침</button>
        <button type="button" onClick={() => setOpenDoc(DATA_SOURCES_DOC)}>식당 정보 출처</button>
        <p>바른인증식당 v2.0 · 운영 책임자 이효범</p>
        <p>본 서비스의 식재료·영양 정보는 공공데이터 기반 추정치입니다.</p>
        <p>© 2026 바른인증식당. All rights reserved.</p>
      </footer>
      </div>
      {openDoc && <LegalModal doc={openDoc} onClose={() => setOpenDoc(null)} />}
    </MobileFrame>
  )
}
