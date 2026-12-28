// src/domains/owner/pages/StoreRegistration.jsx

import { useState, useRef, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import CertBadge from '@/shared/ui/CertBadge'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { BIZ_TYPE } from '@/shared/constants/tag'
import { OwnerApi } from '../api/owner.api'
import { DAYS_OF_WEEK } from '../constants'
import { CERT_OPTIONS, CERT_NAME_TO_KEY } from '@/shared/constants/cert'
import { parseCerts } from '@/shared/utils/certs'
import { storeRegistrationSchema } from '../schemas/storeSchemas'
import { districtOf } from '@/shared/constants/region'
import { useAutoFormat } from '@/core/hooks/useAutoFormat'
import LegalModal from '@/shared/ui/LegalModal'
import { OWNER_TERMS_DOC, OWNER_CONSENT_DOC, OWNER_NTS_DOC } from '@/shared/legal/ownerTerms'
import AddressSearchModal from '../components/AddressSearchModal'
import Icon from '@/shared/ui/Icon'
import './owner.css'

export default function StoreRegistration({ initialData, onBack, onDone }) {
  const { user } = useAuth()
  const toast = useToast()
  const fileRef = useRef(null)
  const [showAddr, setShowAddr] = useState(false)
  const [busy, setBusy] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [agreedNts, setAgreedNts] = useState(false)
  const [openDoc, setOpenDoc] = useState(false)

  // [F-3] 모드·저장 대상 마운트 시 1회 캡처
  const [initial] = useState(() => initialData)
  const isClaim = !!initial
  // 제출 도중 실패해도 이미 만들어진 가게를 다시 쓴다
  const createdIdRef = useRef(null)

  // 공공데이터 업종(한식 (국밥/탕/면), 일반음식점 등)은 앱의 선택지에 없어 그대로 두면 빈칸이 된다
  const bizTypes = BIZ_TYPE.filter((t) => t !== '전체')
  if (initial?.biz_type && !bizTypes.includes(initial.biz_type)) bizTypes.unshift(initial.biz_type)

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
      si: districtOf(initialData) || initialData?.si || '',
      emd: initialData?.emd ?? '',
      lat: initialData?.lat ?? null,
      lng: initialData?.lng ?? null,
      business_days: initialData?.business_days ?? [],
      open_time: initialData?.open_time?.substring(0, 5) ?? '',
      close_time: initialData?.close_time?.substring(0, 5) ?? '',
      closed_days: initialData?.closed_days ?? '',
      certs: parseCerts(initialData?.certs).filter((c) => CERT_OPTIONS.includes(c)),
      biz_reg_number: '',
      owner_name: '',
      opened_on: '',
    },
    mode: 'onBlur',
  })

  const { handlePhone, handleBizNumber, handleOpenedOn } = useAutoFormat(setValue)

  const businessDays = watch('business_days') ?? []
  const certs = watch('certs') ?? []
  const roadName = watch('road_name')
  const lotNum = watch('lot_num')

  // [F-4] 파일 상태 (RHF 부적합 — useState 유지)
  const [bizFile, setBizFile] = useState(null)
  const [bizPreview, setBizPreview] = useState('')
  const [certFiles, setCertFiles] = useState({}) // { '식품안심업소': { file, preview }, ... }

  // 화면을 떠날 때만 정리한다. 파일을 하나 고를 때마다 정리하면 보고 있는 다른 미리보기까지 끊긴다
  const previewsRef = useRef([])
  previewsRef.current = [bizPreview, ...Object.values(certFiles).map((f) => f.preview)].filter(Boolean)
  useEffect(() => () => previewsRef.current.forEach((url) => URL.revokeObjectURL(url)), [])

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
    setValue('si', addressData.si)
    setValue('emd', addressData.emd)
    setValue('lat', addressData.lat)
    setValue('lng', addressData.lng)
  }

  const onSubmit = async (data) => {
    if (!bizFile) return toast.error('사업자등록증 사진을 첨부해 주세요.')
    if (data.lat == null || data.lng == null) return toast.error('가게의 지도 위치가 없습니다. 주소를 다시 검색해 주세요.')

    // 새 가게의 인증 마크는 증명서를 낸 것만 표시된다. 공공데이터에 있던 마크는 증명서가 없어도 된다
    const kept = initial?.is_verified ? parseCerts(initial.certs) : []
    const unproven = data.certs.find((c) => !certFiles[c] && !kept.includes(c))
    if (!initial?.is_verified && !data.certs.length) return toast.error('바른인증식당에는 인증받은 식당만 나와요. 받은 인증 마크를 고르고 증명서 사진을 첨부해 주세요.')
    if (unproven) return toast.error(`${unproven} 증명서 사진을 첨부하거나 선택을 해제해 주세요.`)

    setBusy(true)
    try {
      const payload = {
        owner_id: user.id,
        store_name: data.store_name,
        biz_type: data.biz_type,
        phone: data.phone || null,
        road_name: data.road_name,
        lot_num: data.lot_num,
        si: data.si,
        emd: data.emd,
        lat: data.lat,
        lng: data.lng,
        business_days: data.business_days,
        open_time: data.open_time ? `${data.open_time}:00` : null,
        close_time: data.close_time ? `${data.close_time}:00` : null,
        closed_days: data.closed_days,
        certs: data.certs.length ? data.certs.join(',') : null,
        biz_reg_number: data.biz_reg_number,
        owner_name: data.owner_name,
        opened_on: data.opened_on,
      }

      // [수정] certFiles 객체를 그대로 전달 (한글 키 사용)
      const certPayload = {}
      for (const c of data.certs) {
        if (certFiles[c]?.file) {
          certPayload[c] = certFiles[c].file
        }
      }

      await OwnerApi.submitRegistration({
        userId: user.id,
        storePayload: payload,
        bizRegFile: bizFile,
        certFiles: certPayload,
        initialStoreId: isClaim ? initial.id : createdIdRef.current,
        onStoreCreated: (id) => { createdIdRef.current = id },
      })

      toast.success(isClaim ? '서류가 접수되었습니다. (영업일 1~2일 내 심사)' : '신규 가게 등록이 접수되었습니다. (영업일 1~2일 내 심사)')
      await onDone()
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
          <button className="ow-back" onClick={onBack} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>
          <h1>{isClaim ? '서류 제출 및 가게 연동' : '신규 가게 등록'}</h1>
        </header>

        <main className="ow-main">
          <h2 className="ow-greet reveal">{isClaim ? '마지막 단계입니다!' : '환영합니다, 사장님'}</h2>
          <p className="ow-greet-sub reveal" style={{ '--d': '40ms' }}>
            안전한 서비스 운영을 위해 <b>사업자 및 공공 인증 서류</b>가 필요합니다.
          </p>

          {isClaim && (
            <div className="ow-banner ow-banner-info reveal" style={{ '--d': '60ms' }}>
              <Icon name="shield" size={22} />
              <div><strong>공공데이터 정보 보호 중</strong>
                <p>소유권 확인을 위해 최초 연동 시 상호명·주소는 수정할 수 없습니다. 주소는 승인 후 [가게 정보 수정]에서 바꿀 수 있습니다.</p></div>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit, () => toast.error('빠진 항목이 있어요. 빨간 글씨를 확인해 주세요.'))} className="card reveal" style={{ '--d': '80ms', padding: 24 }}>
            <h3 className="ow-section">사업자 신원 인증</h3>
            <div className="field">
              <label className="label" htmlFor="biz_reg_number">사업자등록번호 <span className="req">*</span></label>
              <input
                id="biz_reg_number"
                inputMode="numeric"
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
              <label className="label" htmlFor="owner_name">대표자 이름 <span className="req">*</span></label>
              <input id="owner_name" className="input" placeholder="사업자등록증에 적힌 이름" maxLength={50} autoComplete="off" {...register('owner_name')} />
              {errors.owner_name && <p className="field-error">{errors.owner_name.message}</p>}
            </div>
            <div className="field">
              <label className="label" htmlFor="opened_on">개업일 <span className="req">*</span></label>
              <input
                id="opened_on"
                inputMode="numeric"
                className="input"
                placeholder="예) 2015-03-02"
                maxLength={10}
                aria-describedby="opened_on-hint"
                {...register('opened_on')}
                onChange={(e) => {
                  register('opened_on').onChange(e)
                  handleOpenedOn(e)
                }}
              />
              {errors.opened_on && <p className="field-error">{errors.opened_on.message}</p>}
              <p id="opened_on-hint" className="field-hint">사업자등록증의 &lsquo;개업연월일&rsquo;이에요. 하나라도 다르면 국세청 확인에서 맞지 않다고 나와요.</p>
            </div>
            <div className="field">
              <span className="label">사업자등록증 사진 <span className="req">*</span></span>
              <input type="file" accept="image/*" ref={fileRef} onChange={onBizFile} style={{ display: 'none' }} />
              <button type="button" className="ow-filebox" onClick={() => fileRef.current.click()}>
                <Icon name="plus" size={20} />{bizFile ? '다른 사진으로 변경하기' : '터치하여 앨범에서 선택'}
              </button>
              {bizPreview && <img src={bizPreview} alt="사업자등록증 미리보기" className="ow-preview" />}
            </div>

            <hr className="ow-hr" />
            <h3 className="ow-section">공공 인증 마크 {initial?.is_verified ? <small>(선택)</small> : <small>(하나 이상)</small>}</h3>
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
                <span className="label">{c} 증명서 사진</span>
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
                    <Icon name="file-check" size={20} />
                    {certFiles[c] ? <>파일 선택 완료 <Icon name="check" size={16} style={{ verticalAlign: '-2px' }} /> (클릭하여 변경)</> : `${c} 증명서 첨부`}
                  </button>

                  {certFiles[c] && (
                    <Button
                      type="button"
                      variant="danger-ghost"
                      onClick={() => removeCertFile(c)}
                      aria-label={`${c} 증명서 제거`}
                      style={{ padding: '8px 12px', minWidth: 'auto' }}
                    >
                      <Icon name="close" size={18} />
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
            <h3 className="ow-section">가게 기본 정보</h3>
            <div className="field">
              <label className="label" htmlFor="store_name">가게 이름 <span className="req">*</span></label>
              <input id="store_name" className="input" readOnly={isClaim}
                style={isClaim ? { background: 'var(--surface-warm)', color: 'var(--ink-500)' } : undefined}
                {...register('store_name')} />
              {errors.store_name && <p className="field-error">{errors.store_name.message}</p>}
            </div>
            <div className="field">
              <label className="label" htmlFor="biz_type">업종 <span className="req">*</span></label>
              <select id="biz_type" className="select" {...register('biz_type')}>
                {bizTypes.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              {errors.biz_type && <p className="field-error">{errors.biz_type.message}</p>}
            </div>
            <div className="field">
              <label className="label" htmlFor="phone">연락처</label>
              <input
                id="phone"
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
              <span className="label">가게 주소 <span className="req">*</span></span>
              {!isClaim && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAddr(true)}
                  style={{ marginBottom: 10 }}
                >
                  <Icon name="search" size={18} />주소 검색
                </Button>
              )}
              <input type="hidden" {...register('road_name')} />
              <input type="hidden" {...register('lot_num')} />
              <input type="hidden" {...register('si')} />
              <input type="hidden" {...register('emd')} />
              <input type="hidden" {...register('lat')} />
              <input type="hidden" {...register('lng')} />
              {roadName && (
                <div className="ow-addrbox">
                  <p><Icon name="map-pin" size={16} /> {roadName} {lotNum && <span>(지번: {lotNum})</span>}</p>
                </div>
              )}
              {errors.road_name && <p className="field-error">{errors.road_name.message}</p>}
            </div>

            <hr className="ow-hr" />
            <h3 className="ow-section">⏰ 운영 정보</h3>
            <div className="field">
              <span className="label" id="days-label">영업일</span>
              <div className="ow-day-grid" role="group" aria-labelledby="days-label">
                {DAYS_OF_WEEK.map((d) => (
                  <button key={d} type="button" aria-pressed={businessDays.includes(d)} className={`ow-day ${businessDays.includes(d) ? 'on' : ''}`} onClick={() => toggleDay(d)}>{d}</button>
                ))}
              </div>
            </div>
            <div className="ow-time-grid">
              <div className="field"><label className="label" htmlFor="open_time">오픈</label><input id="open_time" className="input" type="time" {...register('open_time')} /></div>
              <div className="field"><label className="label" htmlFor="close_time">마감</label><input id="close_time" className="input" type="time" {...register('close_time')} /></div>
            </div>
            {errors.close_time && <p className="field-error">{errors.close_time.message}</p>}
            <div className="field">
              <label className="label" htmlFor="closed_days">휴무일 안내</label>
              <input id="closed_days" className="input" placeholder="예) 매주 월요일, 명절 연휴"
                {...register('closed_days')} />
              {errors.closed_days && <p className="field-error">{errors.closed_days.message}</p>}
            </div>

            <section className="ow-consent" aria-labelledby="owner-consent-title">
              <h3 id="owner-consent-title">{OWNER_CONSENT_DOC.title}</h3>
              <dl>
                {OWNER_CONSENT_DOC.rows.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}
              </dl>
              <label className="ow-consent-check">
                <input type="checkbox" checked={agreed} onChange={() => setAgreed((v) => !v)} />
                <span>개인정보를 모으고 쓰는 데 동의하고, 사장님 이용약관에 동의합니다</span>
              </label>
              <h3 className="ow-consent-next">{OWNER_NTS_DOC.title}</h3>
              <dl>
                {OWNER_NTS_DOC.rows.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}
              </dl>
              <label className="ow-consent-check">
                <input type="checkbox" checked={agreedNts} onChange={() => setAgreedNts((v) => !v)} />
                <span>국세청에 보내 확인하는 데 동의합니다</span>
              </label>
              <button type="button" className="ow-consent-link" onClick={() => setOpenDoc(true)}>사장님 이용약관 보기</button>
            </section>

            <Button type="submit" size="lg" block disabled={busy || !agreed || !agreedNts} style={{ marginTop: 8 }}>
              {busy ? '제출 중…' : isClaim ? '서류 제출하기' : '가게 등록 신청하기'}
            </Button>
          </form>
        </main>
      </MobileFrame>

      {openDoc && <LegalModal doc={OWNER_TERMS_DOC} onClose={() => setOpenDoc(false)} />}

      {/* ✅ 수정: 인라인 모달 → AddressSearchModal 컴포넌트 */}
      {showAddr && (
        <AddressSearchModal
          onClose={() => setShowAddr(false)}
          onComplete={handleAddressComplete}
        />
      )}
    </>
  )
}