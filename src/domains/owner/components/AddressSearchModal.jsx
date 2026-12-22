// src/domains/owner/components/AddressSearchModal.jsx
import { useRef, useState, useEffect } from 'react'
import Button from '@/shared/ui/Button'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { geocodeAddress } from '@/core/lib/geocode'
import Icon from '@/shared/ui/Icon'

/**
 * [v3.2] 공용 주소 검색 모달
 * 
 * 사용처:
 * - StoreRegistration.jsx (신규 등록)
 * - StoreEdit.jsx (심사 후 수정)
 * 
 * 기능:
 * 1. Daum Postcode API로 주소 검색
 * 2. Naver Maps Geocode로 lat/lng 자동 변환
 * 3. 도로명주소와 지번주소를 모두 반환
 * 
 * 출처:
 * - Daum Postcode API: https://postcode.map.daum.net/guide
 * - Naver Maps Geocoding: https://navermaps.github.io/node.js/
 */
const SCRIPT_SRC = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js'

const loadPostcodeScript = () => new Promise((resolve, reject) => {
    if (window.daum?.Postcode) return resolve()
    // 실패한 script 태그는 다시 불러오지 않으므로 지우고 새로 붙인다
    document.querySelector(`script[src="${SCRIPT_SRC}"]`)?.remove()
    const script = document.createElement('script')
    script.src = SCRIPT_SRC
    script.onload = resolve
    script.onerror = reject
    document.body.appendChild(script)
})

export default function AddressSearchModal({ onClose, onComplete }) {
    const cardRef = useRef(null)
    const postcodeRef = useRef(null)
    const [isProcessing, setIsProcessing] = useState(false)
    const [failed, setFailed] = useState(false)
    const [attempt, setAttempt] = useState(0)
    useModalA11y(cardRef, onClose)

    // 부모가 다시 그려져도 검색창을 새로 만들지 않도록 콜백은 ref로 읽는다
    const callbacks = useRef({})
    callbacks.current = { onClose, onComplete }

    useEffect(() => {
        let active = true

        const handleComplete = async (data) => {
            setIsProcessing(true)

            const result = {
                road_name: data.roadAddress || data.jibunAddress || '',
                lot_num: data.jibunAddress || data.autoJibunAddress || '',
                // 홈의 지역 필터와 같은 단위로 저장: 시(제주시) + 법정동·읍·면(애월읍)
                si: data.sigungu || data.sido || '',
                emd: data.bname1 || data.bname || '',
                lat: null,
                lng: null,
            }

            // ✅ [v3.2.2] 서버 측 Geocoding (Edge Function 경유)
            //    - window.naver JS SDK 의존성 제거
            //    - Secrets로 키 관리, 화이트리스트 무관
            try {
                const { lat, lng } = await geocodeAddress(data.roadAddress || data.jibunAddress)
                result.lat = lat
                result.lng = lng
            } catch (error) {
                console.error('[AddressSearchModal] Geocode 실패:', error)
            }

            if (!active) return // 좌표를 찾는 사이 창을 닫았으면 반영하지 않는다
            callbacks.current.onComplete(result)
            callbacks.current.onClose()
        }

        loadPostcodeScript()
            .then(() => {
                if (!active || !postcodeRef.current) return
                postcodeRef.current.innerHTML = ''
                new window.daum.Postcode({ oncomplete: handleComplete, width: '100%', height: '100%' })
                    .embed(postcodeRef.current)
            })
            .catch(() => { if (active) setFailed(true) })

        return () => { active = false }
    }, [attempt])

    const retry = () => { setFailed(false); setAttempt((n) => n + 1) }

    return (
        <div className="ow-addrmodal open" onClick={onClose}>
            <div className="ow-addrmodal-card" ref={cardRef} role="dialog" aria-modal="true" aria-label="주소 검색" tabIndex={-1}
                onClick={(e) => e.stopPropagation()}>
                <div className="ow-addrmodal-head">
                    <strong role="status">{isProcessing ? '지도 위치를 찾는 중…' : '도로명 주소 검색'}</strong>
                    <Button variant="ghost" onClick={onClose} aria-label="닫기"
                        style={{ minWidth: 'auto', padding: '8px 12px', position: 'absolute', top: 12, right: 12 }}>
                        <Icon name="close" size={18} />
                    </Button>
                </div>
                {failed ? (
                    <div style={{ padding: '48px 24px', textAlign: 'center' }}>
                        <p style={{ marginBottom: 16 }}>주소 검색을 불러오지 못했습니다.<br />네트워크 연결을 확인해 주세요.</p>
                        <Button variant="ghost" onClick={retry}>다시 시도</Button>
                    </div>
                ) : (
                    <div ref={postcodeRef} className="ow-addrmodal-body" />
                )}
            </div>
        </div>
    )
}
