// src/domains/owner/components/AddressSearchModal.jsx
import { useRef, useState, useEffect } from 'react'
import Button from '@/shared/ui/Button'
import { normalizeAddress } from '@/core/utils/address'   // ✅ v3.3
import { geocodeAddress } from '@/core/lib/geocode'  // ✅ Edge Function 경유

export default function AddressSearchModal({ isOpen, onClose, onComplete }) {
    const postcodeRef = useRef(null)
    const [isProcessing, setIsProcessing] = useState(false)

    // 부모가 인라인 콜백을 넘겨도 검색창이 다시 embed 되지 않도록 ref로 최신값만 참조
    const onCompleteRef = useRef(onComplete)
    const onCloseRef = useRef(onClose)
    onCompleteRef.current = onComplete
    onCloseRef.current = onClose

    useEffect(() => {
        if (!isOpen) return

        const loadPostcode = () => {
            if (postcodeRef.current) postcodeRef.current.innerHTML = ''

            new window.daum.Postcode({
                oncomplete: async (data) => {
                    setIsProcessing(true)

                    const result = {
                        ...normalizeAddress(data),
                        lat: null,
                        lng: null,
                    }

                    // ✅ 서버 측 Geocoding (Edge Function 경유)
                    //    - window.naver JS SDK 의존성 제거
                    //    - Secrets로 키 관리, 화이트리스트 무관
                    try {
                        const { lat, lng } = await geocodeAddress(result.road_name || result.lot_num)
                        result.lat = lat
                        result.lng = lng
                    } catch (error) {
                        console.error('[AddressSearchModal] Geocode 실패:', error)
                    }

                    setIsProcessing(false)
                    onCompleteRef.current(result)
                    onCloseRef.current()
                },
                width: '100%',
                height: '100%',
            }).embed(postcodeRef.current)
        }

        if (window.daum?.Postcode) {
            loadPostcode()  // ✅ 수정: load() → loadPostcode()
            return
        }

        const scriptSrc = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js'
        const existing = document.querySelector(`script[src="${scriptSrc}"]`)
        if (existing) {
            existing.addEventListener('load', loadPostcode, { once: true })  // ✅ 수정: load → loadPostcode
            return
        }
        const script = document.createElement('script')
        script.src = scriptSrc
        script.onload = loadPostcode  // ✅ 수정: load → loadPostcode
        document.body.appendChild(script)
    }, [isOpen])

    if (!isOpen) return null

    return (
        <div className="ow-addrmodal open" onClick={onClose}>
            <div
                className="ow-addrmodal-card"
                role="dialog"
                aria-modal="true"
                aria-label="주소 검색"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="ow-addrmodal-head">
                    <strong>{isProcessing ? '좌표 변환 중...' : '도로명 주소 검색'}</strong>
                    <Button
                        variant="ghost"
                        onClick={onClose}
                        aria-label="닫기"
                        style={{
                            minWidth: 'auto',
                            padding: '8px 12px',
                            position: 'absolute',
                            top: 12,
                            right: 12,
                        }}
                    >
                        ✕
                    </Button>
                </div>
                <div ref={postcodeRef} className="ow-addrmodal-body" />
            </div>
        </div>
    )
}