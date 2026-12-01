// src/domains/owner/pages/StoreRegistration.jsx

import { useState, useRef, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import CertBadge from '@/shared/ui/CertBadge'
import { parseCerts } from '@/shared/lib/certs'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/app/providers/ToastProvider'
import { BIZ_TYPE } from '@/shared/constants/tag'
import { OwnerApi } from '../api/owner.api'
import { DAYS_OF_WEEK } from '../constants'
import { CERT_OPTIONS, CERT_NAME_TO_KEY } from '@/shared/constants/cert'
import { storeRegistrationSchema } from '../schemas/storeSchemas'
import { useAutoFormat } from '@/core/hooks/useAutoFormat'
import AddressSearchModal from '../components/AddressSearchModal'
import { geocodeAddress } from '@/core/lib/geocode'
import './owner.css'

export default function StoreRegistration({ initialData, onBack, onDone }) {
  const { user } = useAuth()
  const toast = useToast()
  const fileRef = useRef(null)
  const [showAddr, setShowAddr] = useState(false)
  const [busy, setBusy] = useState(false)

  // [F-3] 모드·저장 대상 마운트 시 1회 캡처
  const [initial] = useState(() => initialData)
  const isClaim = !!initial

  /*
   * [React Hook Form + Zod] 하이브리드
   * - 텍스트 필드: register + Zod 검증
   * - 파일·주소·토글: setValue / useState (비정형 입력)
   */
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(storeRegistrationSchema),
    defaultValues: {
      store_name: initialData?.store_name ?? '',
      biz_type: initialData?.biz_type ?? '한식',
      phone: initialData?.phone ?? '',
      road_name: initialData?.road_name ?? '',
      lot_num: initialData?.lot_num ?? '',
      si: initialData?.si ?? '',
      sigungu: initialData?.sigungu ?? '',
      emd: initialData?.emd ?? '',
      lat: initialData?.lat ?? null,
      lng: initialData?.lng ?? null,
      business_days: initialData?.business_days ?? [],
      open_time: initialData?.open_time?.substring(0, 5) ?? '',
      close_time: initialData?.close_time?.substring(0, 5) ?? '',
      closed_days: initialData?.closed_days ?? '',
      certs: parseCerts(initialData?.certs),
      biz_reg_number: '',
    },
    mode: 'onBlur',
  })

  const { handlePhone, handleBizNumber } = useAutoFormat(setValue)

  const businessDays = watch('business_days') ?? []
  const certs = watch('certs') ?? []
  const roadName = watch('road_name')
  const lotNum = watch('lot_num')

  // [F-4] 파일 상태 (RHF 부적합 — useState 유지)
  const [bizFile, setBizFile] = useState(null)
  const [bizPreview, setBizPreview] = useState('')
  const [certFiles, setCertFiles] = useState({}) // { '식품안심업소': { file, preview }, ... }

  /*
   * 언마운트 시에만 미리보기 URL 해제.
   * (deps에 상태를 넣으면 상태가 바뀔 때마다 cleanup이 돌아
   *  아직 화면에 표시 중인 미리보기까지 revoke되어 이미지가 깨짐)
   * 교체·삭제 시점의 revoke는 각 핸들러가 직접 처리한다.
   */
  const previewsRef = useRef({ bizPreview, certFiles })
  previewsRef.current = { bizPreview, certFiles }
  useEffect(() => {
    return () => {
      const { bizPreview: biz, certFiles: certs } = previewsRef.current
      if (biz) URL.revokeObjectURL(biz)
      Object.values(certs).forEach((f) => f.preview && URL.revokeObjectURL(f.preview))
    }
  }, [])

  const toggleDay = (d) => {
    const next = businessDays.includes(d)
      ? businessDays.filter((x) => x !== d)
      : [...businessDays, d]
    setValue('business_days', next)
  }

  const toggleCert = (c) => {
    const next = certs.includes(c)
      ? certs.filter((x) => x !== c)
      : [...certs, c]
    setValue('certs', next)

    // [추가] 배지 해제 시 해당 파일도 제거
    if (!next.includes(c) && certFiles[c]) {
      URL.revokeObjectURL(certFiles[c].preview)
      setCertFiles((prev) => {
        const updated = { ...prev }
        delete updated[c]
        return updated
      })
    }
  }

  const onBizFile = (e) => {
    const f = e.target.files?.[0]
    if (!f) return

    // [수정] validateImageFile 대신 직접 검증 (파일 개수 제한 없음)
    if (!f.type.startsWith('image/')) {
      toast.error('이미지 파일만 업로드 가능합니다.')
      return
    }
    if (f.size > 10 * 1024 * 1024) { // 10MB 제한
      toast.error('파일 크기는 10MB 이하여야 합니다.')
      return
    }

    if (bizPreview) URL.revokeObjectURL(bizPreview)
    setBizFile(f)
    setBizPreview(URL.createObjectURL(f))
  }

  const onCertFile = (cert, e) => {
    const f = e.target.files?.[0]
    if (!f) return

    // 파일 검증
    if (!f.type.startsWith('image/')) {
      toast.error('이미지 파일만 업로드 가능합니다.')
      return
    }
    if (f.size > 10 * 1024 * 1024) {
      toast.error('파일 크기는 10MB 이하여야 합니다.')
      return
    }

    // 기존 미리보기 정리
    if (certFiles[cert]?.preview) {
      URL.revokeObjectURL(certFiles[cert].preview)
    }

    // 새 파일 추가
    setCertFiles((prev) => ({
      ...prev,
      [cert]: {
        file: f,
        preview: URL.createObjectURL(f)
      }
    }))

    // 파일 input 초기화 (같은 파일 재선택 가능)
    e.target.value = ''
  }

  // [수정] 배지 파일 제거 함수 추가
  const removeCertFile = (cert) => {
    if (certFiles[cert]?.preview) {
      URL.revokeObjectURL(certFiles[cert].preview)
    }
    setCertFiles((prev) => {
      const updated = { ...prev }
      delete updated[cert]
      return updated
    })
  }

  const certInputId = (cert) => {
    const dbKey = CERT_NAME_TO_KEY[cert]
    if (!dbKey) {
      console.warn(`[StoreRegistration] 알 수 없는 배지: ${cert}`)
      return `cert-unknown-${Math.random().toString(36).slice(2, 8)}`
    }
    return `cert-${dbKey}`
  }

  /**
  * ✅ AddressSearchModal 완료 핸들러
  */
  const handleAddressComplete = (addressData) => {
    setValue('road_name', addressData.road_name, { shouldValidate: true })
    setValue('lot_num', addressData.lot_num)
    setValue('si', addressData.si, { shouldValidate: true })
    setValue('sigungu', addressData.sigungu)
    setValue('emd', addressData.emd, { shouldValidate: true })
    setValue('lat', addressData.lat)
    setValue('lng', addressData.lng)

    if (addressData.lat == null || addressData.lng == null) {
      toast.error('좌표 변환에 실패했습니다. 주소 검색을 다시 시도해 주세요.')
    }
  }

  const onSubmit = async (data) => {
    if (!bizFile) return toast.error('사업자등록증 사진을 첨부해 주세요.')

    setBusy(true)
    try {
      /*
       * 좌표 보장: 좌표가 없으면 지도 마커·내 주변 검색에서 가게가 빠진다.
       * - 주소 검색 때 좌표 변환이 실패했거나, 공공데이터에 좌표가 없는 가게(연동)일 수 있음
       * - 제출 직전에 한 번 더 서버 지오코딩을 시도
       */
      let { lat, lng } = data
      if (lat == null || lng == null) {
        try {
          ({ lat, lng } = await geocodeAddress(data.road_name || data.lot_num))
        } catch {
          lat = null; lng = null
        }
      }
      if (lat == null || lng == null) {
        if (!isClaim) {
          toast.error('주소의 좌표를 찾지 못했습니다. 주소 검색을 다시 해 주세요.')
          return
        }
        // 연동은 주소 수정이 불가 → 제출은 허용하고 관리자 심사 때 보정
        toast.info('좌표를 찾지 못해 지도 표시가 늦어질 수 있어요. 심사 중 관리자가 보정합니다.')
      }

      const payload = {
        owner_id: user.id,
        store_name: data.store_name,
        biz_type: data.biz_type,
        phone: data.phone || null,
        road_name: data.road_name,
        lot_num: data.lot_num,
        si: data.si,
        sigungu: data.sigungu || null,
        emd: data.emd,
        lat,
        lng,
        business_days: data.business_days,
        open_time: data.open_time ? `${data.open_time}:00` : null,
        close_time: data.close_time ? `${data.close_time}:00` : null,
        closed_days: data.closed_days,
        certs: data.certs.length ? data.certs.join(',') : null,
        biz_reg_number: data.biz_reg_number,
      }

      // [수정] certFiles 객체를 그대로 전달 (한글 키 사용)
      const certPayload = {}
      for (const c of data.certs) {
        if (certFiles[c]?.file) {
          certPayload[c] = certFiles[c].file
        }
      }

      console.log('[StoreRegistration] 제출 데이터:', {
        bizFile: bizFile.name,
        certPayload: Object.keys(certPayload),
      })

      await OwnerApi.submitRegistration({
        userId: user.id,
        storePayload: payload,
        bizRegFile: bizFile,
        certFiles: certPayload,
        initialStoreId: isClaim ? initial.id : null,
        alreadyOwned: isClaim && initial.owner_id === user.id,   // 재제출(pending/rejected)
      })

      toast.success(isClaim ? '서류가 다시 접수되었습니다.' : '신규 가게 등록이 접수되었습니다. (영업일 1~2일 내 승인)')
      onDone()
    } catch (err) {
      console.error('[StoreRegistration] 제출 실패:', err)
      toast.error(err.message || '제출 중 오류가 발생했습니다.')
    } finally {
      setBusy(false)
    }
  }


  return (
    <>
      <MobileFrame>
        <header className="ow-subheader">
          <Button
            variant="ghost"
            onClick={onBack}
            aria-label="뒤로"
            style={{ minWidth: 'auto', padding: '8px 12px' }}
          >
            ←
          </Button>
          <h1>{isClaim ? '서류 제출 및 가게 연동' : '신규 가게 등록'}</h1>
        </header>

        <main className="ow-main">
          <h2 className="ow-greet reveal">{isClaim ? '마지막 단계입니다!' : '환영합니다, 사장님! 🎉'}</h2>
          <p className="ow-greet-sub reveal" style={{ '--d': '40ms' }}>
            안전한 서비스 운영을 위해 <b>사업자 및 공공 인증 서류</b>가 필요합니다.
          </p>

          {isClaim && (
            <div className="ow-banner ow-banner-info reveal" style={{ '--d': '60ms' }}>
              <span>🔒</span>
              <div><strong>공공데이터 정보 보호 중</strong>
                <p>소유권 확인을 위해 최초 연동 시 상호명·주소는 수정할 수 없습니다. 승인 후 [가게 정보 수정]에서 변경하세요.</p></div>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="card reveal" style={{ '--d': '80ms', padding: 24 }}>
            <h3 className="ow-section">🔐 사업자 신원 인증</h3>
            <div className="field">
              <label className="label">사업자등록번호 <span className="req">*</span></label>
              <input
                className="input"
                placeholder="예) 123-45-67890"
                maxLength={12}
                {...register('biz_reg_number')}
                onChange={(e) => {
                  register('biz_reg_number').onChange(e)
                  handleBizNumber(e)
                }}
              />
              {errors.biz_reg_number && <p className="field-error">{errors.biz_reg_number.message}</p>}
            </div>
            <div className="field">
              <label className="label">사업자등록증 사진 <span className="req">*</span></label>
              <input type="file" accept="image/*" ref={fileRef} onChange={onBizFile} style={{ display: 'none' }} />
              <button type="button" className="ow-filebox" onClick={() => fileRef.current.click()}>
                <span>📸</span>{bizFile ? '다른 사진으로 변경하기' : '터치하여 앨범에서 선택'}
              </button>
              {bizPreview && <img src={bizPreview} alt="사업자등록증 미리보기" className="ow-preview" />}
            </div>

            <hr className="ow-hr" />
            <h3 className="ow-section">🏆 공공 인증 마크 <small>(선택)</small></h3>
            <div className="ow-cert-grid">
              {CERT_OPTIONS.map((c) => (
                <label key={c} className={`ow-cert ${certs.includes(c) ? 'on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={certs.includes(c)}
                    onChange={() => toggleCert(c)}
                  />
                  <CertBadge cert={c} showIcon />
                </label>
              ))}
            </div>

            {certs.map((c) => (
              <div key={c} className="field" style={{ marginTop: 12 }}>
                <label className="label">{c} 증명서 사진</label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => onCertFile(c, e)}
                    style={{ display: 'none' }}
                    id={certInputId(c)}
                  />
                  <button
                    type="button"
                    className="ow-filebox"
                    onClick={() => document.getElementById(certInputId(c))?.click()}
                    style={{ flex: 1 }}
                  >
                    <span>📎</span>
                    {certFiles[c] ? '파일 선택 완료 ✓ (클릭하여 변경)' : `${c} 증명서 첨부`}
                  </button>

                  {certFiles[c] && (
                    <Button
                      type="button"
                      variant="danger-ghost"
                      onClick={() => removeCertFile(c)}
                      aria-label={`${c} 증명서 제거`}
                      style={{ padding: '8px 12px', minWidth: 'auto' }}
                    >
                      ✕
                    </Button>
                  )}
                </div>

                {certFiles[c]?.preview && (
                  <img
                    src={certFiles[c].preview}
                    alt={`${c} 미리보기`}
                    className="ow-preview"
                    style={{ height: 80, objectFit: 'cover', marginTop: 8 }}
                  />
                )}
              </div>
            ))}

            <hr className="ow-hr" />
            <h3 className="ow-section">📍 가게 기본 정보</h3>
            <div className="field">
              <label className="label">가게 이름 <span className="req">*</span></label>
              <input className="input" readOnly={isClaim}
                style={isClaim ? { background: 'var(--surface-warm)', color: 'var(--ink-300)' } : undefined}
                {...register('store_name')} />
              {errors.store_name && <p className="field-error">{errors.store_name.message}</p>}
            </div>
            <div className="field">
              <label className="label">업종 <span className="req">*</span></label>
              <select className="select" {...register('biz_type')}>
                {BIZ_TYPE.filter((t) => t !== '전체').map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              {errors.biz_type && <p className="field-error">{errors.biz_type.message}</p>}
            </div>
            <div className="field">
              <label className="label">연락처</label>
              <input
                className="input"
                type="tel"
                placeholder="예) 064-123-4567"
                {...register('phone')}
                onChange={(e) => {
                  register('phone').onChange(e)
                  handlePhone(e)
                }}
              />
              {errors.phone && <p className="field-error">{errors.phone.message}</p>}
            </div>
            <div className="field">
              <label className="label">가게 주소 <span className="req">*</span></label>
              {/* ✅ 수정: onClick → setShowAddr(true) */}
              {!isClaim && (
                <Button type="button" variant="ghost" size="sm"
                  onClick={() => setShowAddr(true)} style={{ marginBottom: 10 }}>
                  🔎 주소 검색
                </Button>
              )}
              <input type="hidden" {...register('road_name')} />
              <input type="hidden" {...register('lot_num')} />
              <input type="hidden" {...register('si')} />
              <input type="hidden" {...register('sigungu')} />
              <input type="hidden" {...register('emd')} />
              <input type="hidden" {...register('lat')} />
              <input type="hidden" {...register('lng')} />
              {roadName && (
                <div className="ow-addrbox">
                  <p>📍 {roadName} <span>(지번: {lotNum})</span></p>
                </div>
              )}
              {errors.road_name && <p className="field-error">{errors.road_name.message}</p>}
            </div>

            <hr className="ow-hr" />
            <h3 className="ow-section">⏰ 운영 정보</h3>
            <div className="field">
              <label className="label">영업일</label>
              <div className="ow-day-grid">
                {DAYS_OF_WEEK.map((d) => (
                  <button key={d} type="button" className={`ow-day ${businessDays.includes(d) ? 'on' : ''}`} onClick={() => toggleDay(d)}>{d}</button>
                ))}
              </div>
            </div>
            <div className="ow-time-grid">
              <div className="field"><label className="label">오픈</label><input className="input" type="time" {...register('open_time')} /></div>
              <div className="field"><label className="label">마감</label><input className="input" type="time" {...register('close_time')} /></div>
            </div>
            <div className="field">
              <label className="label">휴무일 안내</label>
              <input className="input" placeholder="예) 매주 월요일, 명절 연휴"
                {...register('closed_days')} />
              {errors.closed_days && <p className="field-error">{errors.closed_days.message}</p>}
            </div>

            <Button type="submit" size="lg" block disabled={busy} style={{ marginTop: 8 }}>
              {busy ? '제출 중…' : isClaim ? '서류 제출하기' : '가게 등록 신청하기'}
            </Button>
          </form>
        </main>
      </MobileFrame>

      {/* ✅ 수정: 인라인 모달 → AddressSearchModal 컴포넌트 */}
      <AddressSearchModal
        isOpen={showAddr}
        onClose={() => setShowAddr(false)}
        onComplete={handleAddressComplete}
      />
    </>
  )
}