// src/domains/owner/components/AddressSearchModal.jsx
import { useRef, useState, useEffect } from 'react'
import Button from '@/shared/ui/Button'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { OwnerApi } from '../api/owner.api'
import Icon from '@/shared/ui/Icon'
import PinPicker from './PinPicker'

/**
 * 가게 주소와 지도 위치를 정하는 창 (StoreRegistration, StoreEdit)
 * 1. 카카오 우편번호 서비스로 주소를 고른다: https://postcode.map.kakao.com/guide
 * 2. 지도에서 핀을 가게에 맞춘다. 저장하는 좌표는 사장님이 정한 이 위치다.
 */
const SCRIPT_SRC = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js'
const SCRIPT_WAIT_MS = 15_000

const loadPostcodeScript = () => new Promise((resolve, reject) => {
    if (window.daum?.Postcode) return resolve()
    // 실패한 script 태그는 다시 불러오지 않으므로 지우고 새로 붙인다
    document.querySelector(`script[src="${SCRIPT_SRC}"]`)?.remove()
    const script = document.createElement('script')
    script.src = SCRIPT_SRC
    script.onload = resolve
    script.onerror = reject
    setTimeout(reject, SCRIPT_WAIT_MS) // 답이 없는 서버를 끝없이 기다리지 않는다
    document.body.appendChild(script)
})

const TITLES = { search: '도로명 주소 검색', finding: '지도 위치를 찾는 중…', pin: '가게 위치 확인' }

export default function AddressSearchModal({ onClose, onComplete }) {
    const cardRef = useRef(null)
    const postcodeRef = useRef(null)
    const [step, setStep] = useState('search') // search → finding → pin
    const [picked, setPicked] = useState(null) // { address, start }
    const [failed, setFailed] = useState(false)
    const [attempt, setAttempt] = useState(0)
    useModalA11y(cardRef, onClose)

    useEffect(() => {
        let active = true

        const handleComplete = async (data) => {
            setStep('finding')

            const address = {
                road_name: data.roadAddress || data.jibunAddress || '',
                lot_num: data.jibunAddress || data.autoJibunAddress || '',
                // 홈의 지역 필터와 같은 단위로 저장: 시(제주시) + 법정동·읍·면(애월읍)
                si: data.sigungu || data.sido || '',
                emd: data.bname1 || data.bname || '',
            }
            const start = await OwnerApi.findStartPoint({ address: address.road_name, city: data.sigungu, emd: address.emd }).catch(() => null)

            if (!active) return // 위치를 찾는 사이 창을 닫았으면 반영하지 않는다
            setPicked({ address, start })
            setStep('pin')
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

    const restart = () => { setFailed(false); setStep('search'); setAttempt((n) => n + 1) }

    const confirm = (point) => {
        onComplete({ ...picked.address, ...point })
        onClose()
    }

    return (
        <div className="ow-addrmodal open" onClick={onClose}>
            <div className="ow-addrmodal-card" ref={cardRef} role="dialog" aria-modal="true" aria-label="가게 주소와 위치" tabIndex={-1}
                onClick={(e) => e.stopPropagation()}>
                <div className="ow-addrmodal-head">
                    <strong role="status">{TITLES[step]}</strong>
                    <button type="button" className="ow-addrmodal-close" onClick={onClose} aria-label="닫기">
                        <Icon name="close" size={18} />
                    </button>
                </div>
                {failed ? (
                    <div style={{ padding: '48px 24px', textAlign: 'center' }}>
                        <p style={{ marginBottom: 16 }}>주소 검색을 불러오지 못했습니다.<br />네트워크 연결을 확인해 주세요.</p>
                        <Button variant="ghost" onClick={restart}>다시 시도</Button>
                    </div>
                ) : step === 'search' ? (
                    <div ref={postcodeRef} className="ow-addrmodal-body" />
                ) : step === 'finding' ? (
                    <div className="ow-pin-loading skeleton" aria-hidden="true" />
                ) : (
                    <PinPicker address={picked.address.road_name} start={picked.start}
                        onConfirm={confirm} onBack={restart} />
                )}
            </div>
        </div>
    )
}
