// src/domains/admin/pages/AdminDashboard.jsx
import { useCallback, useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import EmptyState from '@/shared/ui/EmptyState'
import { useToast } from '@/shared/ui/ToastProvider'
import { AdminApi, pendingQuery, reviewChecksQuery, todoQuery } from '../api/admin.api'
import { rejectDraft } from '../lib/rejectDrafts'
import ReviewSummary from '../components/ReviewSummary'
import ReviewChecks from '../components/ReviewChecks'
import AdminModal from '../components/AdminModal'
import AdminPageHead from '../components/AdminPageHead'
import { CERT_KEY_TO_NAME, CERT_NAME_TO_KEY } from '@/shared/constants/cert'
import { parseCerts } from '@/shared/utils/certs'
import './admin.css'
import './tools.css'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

const PAGE = 20 // 신청이 많아도 한 번에 다 그리지 않는다. 카드마다 확인 조회가 따라간다
const plain = (v) => String(v ?? '').toLowerCase().replace(/[\s-]/g, '')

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
  const confirm = useConfirm()
  const toast = useToast()
  const queryClient = useQueryClient()

  const [preview, setPreview] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [readyIds, setReadyIds] = useState({}) // 세 가지 확인을 마친 신청
  const setReady = useCallback((id, ready) => setReadyIds((prev) => (prev[id] === ready ? prev : { ...prev, [id]: ready })), [])
  const [rejectModal, setRejectModal] = useState(null)  // ← 반려 사유 모달 상태
  const [rejectReason, setRejectReason] = useState('')  // ← 반려 사유 입력

  const { data: items = [], isLoading: loading, isError, isFetching, dataUpdatedAt, refetch } = useQuery(pendingQuery)

  const reload = () => {
    queryClient.invalidateQueries({ queryKey: pendingQuery.queryKey })
    queryClient.invalidateQueries({ queryKey: todoQuery.queryKey })
    queryClient.invalidateQueries({ queryKey: ['admin', 'insights'] })
  }
  const [text, setText] = useState('')
  const [shown, setShown] = useState(PAGE)
  const word = plain(text)
  const found = word
    ? items.filter((item) => plain(`${item.restaurants?.store_name} ${item.restaurants?.road_name} ${item.biz_reg_number}`).includes(word))
    : items

  // 진행 중인 목록 조회가 실패했을 때 '심사 없음'으로 보이지 않게 구분한다
  const loadFailed = isError && items.length === 0

  const viewDoc = async (id, path, title) => {
    try {
      setPreview({ url: await AdminApi.getSignedUrl(id, path), title })
    } catch {
      toast.error('이미지를 불러오지 못했습니다.')
    }
  }

  // 승인 처리
  // 지우지 못하면 심사 화면을 다시 열 때 한 번 더 지운다
  const cleanDocs = useCallback(() => AdminApi.cleanReviewedDocs().catch((e) => toast.error(e.message)), [toast])
  useEffect(() => { cleanDocs() }, [cleanDocs])

  const handleApprove = async (item) => {
    const msg = `[${item.restaurants?.store_name}] 식당을 승인할까요?\n승인하면 사장님이 가게를 관리할 수 있고, 손님 앱에 바로 노출됩니다. 제출한 서류 사진은 지워집니다.`
    if (!(await confirm(msg, { confirmLabel: '승인하기' }))) return
    setBusyId(item.id)
    try {
      await AdminApi.approve(item)
      toast.success('승인 처리되었습니다.')
      setPreview(null)
      reload()
      cleanDocs()

      if (item.owner_id) {
        const told = await AdminApi.notify(item.owner_id, {
          title: '가게 승인 완료',
          body: '바른인증식당에 가게가 등록되었습니다.',
          deeplink: '/owner',
        })
        if (!told) toast.error('승인은 됐지만 사장님에게 알림을 보내지 못했습니다. 전화로 알려 주세요.')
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
    // 국세청 조회 결과가 있으면 사유 초안을 채운다. 관리자가 고쳐서 확정한다
    setRejectReason(rejectDraft(queryClient.getQueryData(reviewChecksQuery(item).queryKey)?.nts_result))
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
      cleanDocs()

      if (rejectModal.owner_id) {
        const told = await AdminApi.notify(rejectModal.owner_id, {
          title: '가게 심사 반려',
          body: `제출하신 서류가 반려되었습니다.\n사유: ${rejectReason}`,
          deeplink: '/owner',
        })
        if (!told) toast.error('반려는 됐지만 사장님에게 알림을 보내지 못했습니다. 전화로 알려 주세요.')
      }
    } catch (e) {
      toast.error(e.message)
      reload() // 다른 관리자가 먼저 처리했을 수 있다
    } finally {
      setBusyId(null)
    }
  }

  // 앱에는 인증받은 식당만 나온다. 새 가게가 증명서를 하나도 안 냈으면 승인할 수 없다 (DB도 막는다)
  const lacksCert = (item) => Boolean(item.biz_reg_url) && !item.restaurants?.is_verified && !Object.values(item.cert_paths ?? {}).some(Boolean)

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
            <Button key={key} variant="ghost" block size="sm" onClick={() => viewDoc(item.id, paths[key], name)}><Icon name="file-check" size={18} />{name}</Button>
          ) : (
            <span key={key} className="admin-missing"><Icon name="alert" size={16} /> {name}: 증명서 없음 {item.restaurants?.is_verified ? '(공공데이터에 있던 마크일 수 있음)' : '(승인해도 이 마크는 표시되지 않음)'}</span>
          )
        })}
      </div>
    )
  }

  return (
    <>
      <AdminPageHead title="서류 심사" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="admin-main">
        <ReviewSummary />

        {loading ? (
          <div className="ow-loading">불러오는 중…</div>
        ) : loadFailed ? (
          <EmptyState title="심사 목록을 불러오지 못했어요" description="네트워크 연결을 확인하고 다시 시도해 주세요."
            actionLabel="다시 시도" onAction={() => refetch()} />
        ) : items.length === 0 ? (
          <EmptyState title="대기 중인 심사가 없어요" description="모든 서류가 처리되었습니다." />
        ) : (
          <>
          <div className="tool-search">
            <Icon name="search" size={20} />
            <input className="input" value={text} onChange={(e) => { setText(e.target.value); setShown(PAGE) }} maxLength={50} enterKeyHint="search"
              placeholder="가게 이름, 주소, 사업자번호" aria-label="심사 신청 찾기" />
          </div>
          <p className="tool-hint" role="status">{word ? `${found.length}건 찾음` : `모두 ${items.length}건`}</p>
          {!found.length && <EmptyState title="맞는 신청이 없어요" description="다른 말로 찾아 보세요." />}
          {found.slice(0, shown).map((item, i) => (
            <article key={item.id} className="card reveal" style={{ '--d': `${(i % PAGE) * 50}ms`, padding: 20 }}>
              <div className="admin-item-head">
                <span className="admin-new">{!item.biz_reg_url ? '작성 중' : item.reject_reason ? '재제출' : '신규 접수'}</span>
                <span className="admin-date">{new Date(item.updated_at ?? item.created_at).toLocaleDateString('ko-KR')}</span>
              </div>
              <h2 className="admin-store">{item.restaurants?.store_name}</h2>
              <p className="admin-addr"><Icon name="map-pin" size={16} /> {item.restaurants?.road_name}</p>
              <p className="admin-addr"><Icon name="utensils" size={16} /> {item.restaurants?.biz_type || '업종 없음'}{item.restaurants?.phone && ` · 신청서 번호 ${item.restaurants.phone}`}</p>
              {item.restaurants && (item.restaurants.lat == null || item.restaurants.lng == null) && (
                <p className="admin-missing"><Icon name="alert" size={16} /> 지도 위치가 없어 승인해도 지도에 나오지 않습니다</p>
              )}
              <p className="admin-biz">사업자번호: {item.biz_reg_number}</p>
              {item.reject_reason && <p className="admin-prev">지난 반려 사유: {item.reject_reason}</p>}

              {item.biz_reg_url ? (
                <Button variant="ghost" block onClick={() => viewDoc(item.id, item.biz_reg_url, '사업자등록증')} style={{ marginBottom: 8 }}>
                  <Icon name="search" size={18} />사업자등록증 확인
                </Button>
              ) : (
                <Button variant="ghost" block disabled style={{ marginBottom: 8, opacity: 0.6 }}>
                  사업자등록증 미제출
                </Button>
              )}

              {renderCerts(item)}
              {item.biz_reg_url && <ReviewChecks item={item} onReady={setReady} />}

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
                  disabled={busyId === item.id || !item.biz_reg_url || lacksCert(item) || !readyIds[item.id]}
                  onClick={() => handleApprove(item)}
                >
                  승인하기
                </Button>
              </div>
              {!item.biz_reg_url && <p className="admin-hint">사업자등록증이 제출되면 승인할 수 있습니다.</p>}
              {lacksCert(item) && <p className="admin-hint">인증 증명서가 없어 승인할 수 없습니다. 반려하고 증명서를 요청해 주세요.</p>}
              {item.biz_reg_url && !lacksCert(item) && !readyIds[item.id] && <p className="admin-hint">세 가지 확인을 모두 마치면 승인할 수 있습니다.</p>}
            </article>
          ))}
          {found.length > shown && <Button variant="ghost" block onClick={() => setShown(shown + PAGE)}>{Math.min(PAGE, found.length - shown)}건 더 보기</Button>}
          </>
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
    </>
  )
}
