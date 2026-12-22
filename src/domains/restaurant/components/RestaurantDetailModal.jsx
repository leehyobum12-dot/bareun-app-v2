import { useRef } from 'react'
import Button from '@/shared/ui/Button'
import SodiumBadge from '@/shared/ui/SodiumBadge'
import CertBadge from '@/shared/ui/CertBadge'
import { parseCerts } from '@/shared/utils/certs'
import { sodiumDailyPercent } from '@/shared/utils/sodium'
import { hasAvoidTagInfo } from '../lib/avoidTags'
import { isSafeUrl } from '@/core/security/validators'
import { openExternalLink, openPlaceSearch } from '@/core/utils/openLink'
import Icon from '@/shared/ui/Icon'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { useSlideSheet } from '@/shared/hooks/useSlideSheet'
import { districtOf } from '@/shared/constants/region'

/* 전화번호 → tel: 링크 (숫자와 + 만 남김) */
const toTelHref = (phone) => {
  const digits = String(phone).replace(/[^\d+]/g, '')
  return digits ? `tel:${digits}` : null
}

/*
 * 가게 상세 모달 (옵션 A)
 * - 라우트 페이지 대신 모달로 상세 제공
 * - dir-overlay/dir-card 스타일 재사용 (Home.css)
 * - URL 동기화(/r/:storeId)는 7-c-1b에서 추가
 */
export default function RestaurantDetailModal({ restaurant: r, onClose, onDirections, healthFilterActive = false }) {
  const [show, handleClose] = useSlideSheet(onClose)

  const cardRef = useRef(null)
  const closeRef = useRef(null)
  useModalA11y(cardRef, handleClose, { initialFocusRef: closeRef, visible: show })

  const certs = parseCerts(r.certs)
  const telHref = r.phone ? toTelHref(r.phone) : null

  return (
    <div className={`dir-overlay ${show ? 'open' : ''}`} onClick={handleClose}>
      <div
        className="dir-card"
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rd-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dir-head">
          <strong id="rd-title"><span aria-hidden="true">🍲 </span>{r.store_name}</strong>
          <button type="button" ref={closeRef} className="dir-close" onClick={handleClose} aria-label={`${r.store_name} 상세 닫기`}><Icon name="close" size={20} /></button>
        </div>

        <div className="rd-body">
          {/* 뱃지 좌 / 업종 우 */}
          <div className="r-card-badges">
            <div className="r-card-badges-left">
              <SodiumBadge sodium={r.est_sodium_mg} isMeasurable={r.is_measurable} />
              {healthFilterActive && !hasAvoidTagInfo(r) && (
                <span className="na-badge na-unknown"><span className="dot" />건강 정보 확인 중</span>
              )}
              {certs.map(c => <CertBadge key={c} cert={c} />)}
            </div>
            <span className="r-card-biz">{r.biz_type}</span>
          </div>

          {/* 상세 필드 — 방어적 렌더링 (없는 필드는 행 자체가 안 보임) */}
          <dl className="rd-list">
            <div className="rd-row">
              <dt>📍 주소</dt>
              <dd>{r.road_name || `${districtOf(r)} ${r.emd ?? ''}`.trim()}</dd>
            </div>
            <div className="rd-row">
              <dt>🧂 나트륨</dt>
              <dd>{r.est_sodium_mg > 0
                ? `${r.is_measurable ? '' : '추정 '}${Number(r.est_sodium_mg).toLocaleString('ko-KR')}mg · 하루 권고량의 약 ${sodiumDailyPercent(r.est_sodium_mg)}%${r.is_measurable ? ' (실측)' : ' (공공데이터 추정치로 실제와 다를 수 있어요)'}`
                : '정보 없음'}</dd>
            </div>
            {r.main_menu && (
              <div className="rd-row"><dt>🍽️ 대표 메뉴</dt><dd>{r.main_menu}</dd></div>
            )}
            {r.phone && (
              <div className="rd-row">
                <dt>📞 연락처</dt>
                <dd>
                  {telHref
                    ? <a className="rd-tel" href={telHref} aria-label={`${r.store_name}에 전화 걸기 ${r.phone}`}>{r.phone}</a>
                    : r.phone}
                </dd>
              </div>
            )}
            {r.open_time && (
              <div className="rd-row"><dt>⏰ 영업시간</dt><dd>{r.open_time} ~ {r.close_time}</dd></div>
            )}
            {r.closed_days && (
              <div className="rd-row"><dt>🗓️ 휴무</dt><dd>{r.closed_days}</dd></div>
            )}
          </dl>

          {/* 행동 버튼 */}
          <div className="rd-actions">
            {isSafeUrl(r.naver_url) ? (
              <Button block onClick={() => openExternalLink(r.naver_url)}>📅 예약하기</Button>
            ) : (
              // 예약 주소가 없는 가게는 전화번호·영업시간을 찾아볼 수 있게 지도 검색으로 잇는다
              <Button block onClick={() => openPlaceSearch(`${districtOf(r)} ${r.store_name}`.trim())}>🔎 카카오맵에서 보기</Button>
            )}
            <Button block variant="ghost" disabled={!r.lat || !r.lng}
              onClick={() => r.lat && r.lng && onDirections(r)}>
              🗺️ 길찾기
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
