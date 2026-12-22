// src/domains/admin/pages/AdminDashboard.jsx
import { supabase } from '@/core/lib/supabase'
import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import { useToast } from '@/shared/ui/ToastProvider'
import { AdminApi } from '../api/admin.api'
import { useNavigate } from 'react-router-dom'
import { CERT_KEY_TO_NAME, CERT_NAME_TO_KEY } from '@/shared/constants/cert'
import { parseCerts } from '@/shared/utils/certs'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import Icon from '@/shared/ui/Icon'
import './admin.css'

const PENDING_KEY = ['admin', 'pending-verifications']

/* 관리자 화면 공용 창: Esc·바깥 클릭으로 닫기, 포커스 가두기 */
function AdminModal({ title, wide, onClose, children }) {
  const cardRef = useRef(null)
  useModalA11y(cardRef, onClose)
  return (
    <div className="admin-modal" onClick={onClose}>
      <div
        ref={cardRef}
        className={`admin-modal-card ${wide ? 'admin-modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="admin-modal-head">
          <strong>{title}</strong>
          <button className="admin-modal-close" onClick={onClose} aria-label="닫기"><Icon name="close" size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

/* 서류 이미지: 불러오는 중·실패를 알려 준다 (실패하면 빈 창만 보이던 문제) */
function DocPreview({ url, title }) {
  const [state, setState] = useState('loading')
  return (
    <div className="admin-doc">
      {state === 'loading' && <p role="status">서류를 불러오는 중…</p>}
      {state === 'error' && <p role="alert">이 서류를 화면에 표시할 수 없습니다. 원본을 열어 확인해 주세요.</p>}
      {state !== 'error' && <img src={url} alt={title} onLoad={() => setState('done')} onError={() => setState('error')} />}
      <a className="btn btn-ghost btn-block" href={url} target="_blank" rel="noopener noreferrer">원본 크게 보기</a>
    </div>
  )
}

export default function AdminDashboard() {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()

  const [preview, setPreview] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [rejectModal, setRejectModal] = useState(null)  // ← 반려 사유 모달 상태
  const [rejectReason, setRejectReason] = useState('')  // ← 반려 사유 입력

  const { data: items = [], isLoading: loading, isError, isFetching, refetch } = useQuery({
    queryKey: PENDING_KEY,
    queryFn: AdminApi.getPendingVerifications,
    staleTime: 0, // 새로 접수된 심사가 바로 보이도록 들어올 때마다 조회
  })

  const reload = () => queryClient.invalidateQueries({ queryKey: PENDING_KEY })
  // 진행 중인 목록 조회가 실패했을 때 '심사 없음'으로 보이지 않게 구분한다
  const loadFailed = isError && items.length === 0

  const viewDoc = async (path, title) => {
    try {
      setPreview({ url: await AdminApi.getSignedUrl(path), title })
    } catch {
      toast.error('이미지를 불러오지 못했습니다.')
    }
  }

  // 승인 처리
  const handleApprove = async (item) => {
    const msg = `[${item.restaurants?.store_name}] 식당을 승인할까요?\n승인하면 사장님이 가게를 관리할 수 있고, 손님 앱에 바로 노출됩니다.`
    if (!window.confirm(msg)) return
    setBusyId(item.id)
    try {
      await AdminApi.approve(item)
      toast.success('승인 처리되었습니다.')
      setPreview(null)
      reload()

      if (item.owner_id) {
        await supabase.functions.invoke('send-push', {
          body: {
            userIds: [item.owner_id],
            title: '가게 승인 완료 🎉',
            body: '바른인증식당에 가게가 등록되었습니다.',
            deeplink: '/owner',
          },
        }).catch(() => { })
      }
    } catch (e) {
      toast.error(e.message)
      reload() // 다른 관리자가 먼저 처리했을 수 있다
    } finally {
      setBusyId(null)
    }
  }

  // 반려 모달 열기
  const openRejectModal = (item) => {
    setRejectModal(item)
    setRejectReason('')
  }

  // 반려 처리 (사유 포함)
  const handleReject = async () => {
    if (!rejectReason.trim()) {
      toast.error('반려 사유를 입력해 주세요.')
      return
    }

    setBusyId(rejectModal.id)
    try {
      await AdminApi.reject(rejectModal, rejectReason.trim())
      toast.success('반려 처리되었습니다.')
      setRejectModal(null)
      setRejectReason('')
      setPreview(null)
      reload()

      if (rejectModal.owner_id) {
        await supabase.functions.invoke('send-push', {
          body: {
            userIds: [rejectModal.owner_id],
            title: '가게 심사 반려',
            body: `제출하신 서류가 반려되었습니다.\n사유: ${rejectReason}`,
            deeplink: '/owner',
          },
        }).catch(() => { })
      }
    } catch (e) {
      toast.error(e.message)
      reload() // 다른 관리자가 먼저 처리했을 수 있다
    } finally {
      setBusyId(null)
    }
  }

  // 사장님이 고른 인증 마크와 제출한 증명서를 함께 보여준다. 마크만 고르고 증명서를 안 낸 경우도 드러나야 한다.
  const renderCerts = (item) => {
    const paths = item.cert_paths && typeof item.cert_paths === 'object' ? item.cert_paths : {}
    const keys = new Set(Object.keys(paths).filter((key) => paths[key]))
    parseCerts(item.restaurants?.certs).forEach((name) => CERT_NAME_TO_KEY[name] && keys.add(CERT_NAME_TO_KEY[name]))
    if (keys.size === 0) return null

    return (
      <div className="admin-certs">
        <p>인증 마크 증명서</p>
        {[...keys].map((key) => {
          const name = CERT_KEY_TO_NAME[key] || key
          return paths[key] ? (
            <Button key={key} variant="ghost" block size="sm" onClick={() => viewDoc(paths[key], name)}>📎 {name}</Button>
          ) : (
            <span key={key} className="admin-missing">⚠️ {name}: 증명서 없음 {item.restaurants?.is_verified ? '(공공데이터에 있던 마크일 수 있음)' : '(승인해도 이 마크는 표시되지 않음)'}</span>
          )
        })}
      </div>
    )
  }

  return (
    <MobileFrame wide>
      <header className="admin-header">
        <h1>관리자 센터</h1>
        <div className="admin-header-actions">
          <button onClick={() => refetch()} disabled={isFetching}>{isFetching ? '확인 중…' : '새로고침'}</button>
          <button onClick={() => navigate('/?guest=1')}>손님 모드</button>
        </div>
      </header>
      <main className="admin-main">
        {!loading && !loadFailed && (
          <div className="admin-count reveal">
            <span className="admin-count-num">{items.length}</span>
            <span>건의 서류 심사가 대기 중입니다</span>
          </div>
        )}

        {loading ? (
          <div className="ow-loading">불러오는 중…</div>
        ) : loadFailed ? (
          <EmptyState title="심사 목록을 불러오지 못했어요" description="네트워크 연결을 확인하고 다시 시도해 주세요."
            actionLabel="다시 시도" onAction={() => refetch()} />
        ) : items.length === 0 ? (
          <EmptyState title="대기 중인 심사가 없어요" description="모든 서류가 처리되었습니다." />
        ) : (
          items.map((item, i) => (
            <article key={item.id} className="card reveal" style={{ '--d': `${i * 50}ms`, padding: 20 }}>
              <div className="admin-item-head">
                <span className="admin-new">{!item.biz_reg_url ? '작성 중' : item.reject_reason ? '재제출' : '신규 접수'}</span>
                <span className="admin-date">{new Date(item.updated_at ?? item.created_at).toLocaleDateString('ko-KR')}</span>
              </div>
              <h2 className="admin-store">{item.restaurants?.store_name}</h2>
              <p className="admin-addr">📍 {item.restaurants?.road_name}</p>
              <p className="admin-addr">🍽️ {item.restaurants?.biz_type || '업종 없음'}{item.restaurants?.phone && ` · 📞 ${item.restaurants.phone}`}</p>
              {item.restaurants && (item.restaurants.lat == null || item.restaurants.lng == null) && (
                <p className="admin-missing">⚠️ 지도 위치가 없어 승인해도 지도에 나오지 않습니다</p>
              )}
              <p className="admin-biz">📋 사업자번호: {item.biz_reg_number}</p>
              {item.reject_reason && <p className="admin-prev">지난 반려 사유: {item.reject_reason}</p>}

              {item.biz_reg_url ? (
                <Button variant="ghost" block onClick={() => viewDoc(item.biz_reg_url, '사업자등록증')} style={{ marginBottom: 8 }}>
                  🔍 사업자등록증 확인
                </Button>
              ) : (
                <Button variant="ghost" block disabled style={{ marginBottom: 8, opacity: 0.6 }}>
                  📭 사업자등록증 미제출
                </Button>
              )}

              {renderCerts(item)}

              <div className="admin-actions">
                <Button
                  variant="danger-ghost"
                  style={{ flex: 1 }}
                  disabled={busyId === item.id}
                  onClick={() => openRejectModal(item)}
                >
                  반려
                </Button>
                <Button
                  style={{ flex: 1 }}
                  disabled={busyId === item.id || !item.biz_reg_url}
                  onClick={() => handleApprove(item)}
                >
                  승인하기
                </Button>
              </div>
              {!item.biz_reg_url && <p className="admin-hint">사업자등록증이 제출되면 승인할 수 있습니다.</p>}
            </article>
          ))
        )}
      </main>

      {/* 서류 미리보기 모달 */}
      {preview && (
        <AdminModal title={preview.title} wide onClose={() => setPreview(null)}>
          <DocPreview url={preview.url} title={preview.title} />
        </AdminModal>
      )}

      {/* 반려 사유 입력 모달 */}
      {rejectModal && (
        <AdminModal title="반려 사유 입력" onClose={() => busyId !== rejectModal.id && setRejectModal(null)}>
          <div className="admin-reject">
            <p id="reject-desc"><strong>{rejectModal.restaurants?.store_name}</strong> 식당의 서류를 반려합니다. 사유는 사장님에게 그대로 전달됩니다.</p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={'반려 사유를 상세히 입력해 주세요.\n예) 사업자등록증의 상호명이 일치하지 않습니다.'}
              aria-label="반려 사유"
              aria-describedby="reject-desc"
              rows={5}
            />
            <div className="admin-actions">
              <Button variant="ghost" block disabled={busyId === rejectModal.id} onClick={() => setRejectModal(null)}>취소</Button>
              <Button variant="danger" block disabled={busyId === rejectModal.id || !rejectReason.trim()} onClick={handleReject}>
                {busyId === rejectModal.id ? '처리 중…' : '반려 확정'}
              </Button>
            </div>
          </div>
        </AdminModal>
      )}
    </MobileFrame>
  )
}
