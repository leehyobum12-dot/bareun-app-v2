import { lazy, Suspense, useRef, useState } from 'react'
import Button from '@/shared/ui/Button'
import { officialCerts, parseCerts } from '@/shared/utils/certs'
import { sodiumDailyPercent, sodiumLevel } from '@/shared/utils/sodium'
import { healthFit } from '../lib/healthFit'
import { isSafeUrl } from '@/core/security/validators'
import { recordAction } from '@/core/lib/usage'
import { openExternalLink, openPlaceSearch } from '@/core/utils/openLink'
import Icon from '@/shared/ui/Icon'
import SponsorSlot from '@/shared/ui/SponsorSlot'
import ShopSlot from '@/shared/ui/ShopSlot'
import { HEALTH_INPUT_ENABLED, SPONSOR_SLOT_DETAIL } from '@/core/config/env'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { useSlideSheet } from '@/shared/hooks/useSlideSheet'
import { useMediaQuery, WIDE_SCREEN } from '@/shared/hooks/useMediaQuery'
import StoreBoard from './StoreBoard'
import StorePhoto from './StorePhoto'
import ShareStore from './ShareStore'
import OpenNow from './OpenNow'
import MenuBoard from './MenuBoard'
import HourRows, { HourAsk, hourItems } from './HourRows'
import DetailHead from './mobile/DetailHead'
import DetailFacts from './mobile/DetailFacts'
import DetailPanel from './desktop/DetailPanel'
import StoreStamp from '@/domains/stamps/components/StoreStamp'
import { areaParts } from '../lib/regions'
import { useStoreBoard } from '../hooks/useStoreBoard'
import { useFeedOn } from '@/domains/feed/hooks/useFeed'
import { isTranslated, locale, placeName, storeName, tr } from '@/core/i18n'

const StoreFeed = lazy(() => import('@/domains/feed/components/StoreFeed'))
const StoreReport = lazy(() => import('@/domains/support/components/StoreReport'))

/* 전화번호 → tel: 링크 (숫자와 + 만 남김) */
const toTelHref = (phone) => {
  const digits = String(phone).replace(/[^\d+]/g, '')
  return digits ? `tel:${digits}` : null
}

/*
 * 가게 상세 모달
 * - 라우트 페이지 대신 모달로 상세 제공 (주소는 /r/:storeId)
 * - 휴대폰은 아래에서 올라오는 창(mobile/, Home.mobile.css), 넓은 화면은 목록 자리에 놓이는 창(desktop/, Home.desktop.css).
 *   넓은 화면에서는 지도를 가리지 않아, 창을 연 채 지도를 움직이고 다른 식당을 누를 수 있다
 * - 공공 지정·나트륨·내 건강 조건은 이 식당을 골라도 되는지 판단할 근거다.
 *   앱이 안전을 보증하는 것처럼 보이지 않게, 확인된 사실과 모르는 것만 적는다.
 */
export default function RestaurantDetailModal({ restaurant: r, onClose, onDirections, onJoin, avoidTags = null, diseases = [], sponsor = null, opened = false }) {
  const [show, handleClose] = useSlideSheet(onClose, opened)
  const wide = useMediaQuery(WIDE_SCREEN)

  const cardRef = useRef(null)
  const closeRef = useRef(null)
  const [reporting, setReporting] = useState(false)
  useModalA11y(cardRef, handleClose, { initialFocusRef: closeRef, visible: show })

  const feedOn = useFeedOn()
  const storeBoard = useStoreBoard(r.id)
  const publicFacts = storeBoard?.facts
  const certs = parseCerts(r.certs)
  const official = officialCerts(r.certs)
  const level = sodiumLevel(r.est_sodium_mg)
  const sodiumText = level && `${r.is_measurable ? '' : tr('추정 ')}${Number(r.est_sodium_mg).toLocaleString(locale())}mg`
  const fit = healthFit(r, avoidTags, diseases)
  const telHref = r.phone ? toTelHref(r.phone) : null
  const place = placeName(...areaParts(r), r.emd)
  // 도로명 주소는 택시와 지도 앱에 그대로 보여 줄 수 있게 한국어로 둔다
  const address = isTranslated() && r.road_name ? <>{place}<span className="name-ko" lang="ko">{r.road_name}</span></> : r.road_name || place

  const sodiumTone = { 'na-safe': 'good', 'na-danger': 'warn' }[level?.cls] ?? 'none'
  const showFit = HEALTH_INPUT_ENABLED || diseases?.length > 0
  const sodiumLine = level && `${sodiumText} · ${tr('하루 권고량의 약 {percent}%', { percent: sodiumDailyPercent(r.est_sodium_mg) })}${r.is_measurable ? tr(' (실측)') : tr(' (공공데이터 추정치로 실제와 다를 수 있어요)')}`
  const phone = r.phone && (telHref
    ? <a className="rd-tel" href={telHref} onClick={() => recordAction('call')} aria-label={tr('{store_name}에 전화 걸기 {phone}', { store_name: storeName(r.store_name), phone: r.phone })}>{r.phone}</a>
    : r.phone)
  const hasHours = r.open_time || r.closed_days || hourItems(r, publicFacts).some(({ shown }) => shown)
  const hours = hasHours && (
    <>
      <OpenNow store={r} facts={publicFacts} today={storeBoard?.today} />
      {r.open_time && (
        <div className="rd-row"><dt>{tr('영업시간')}</dt><dd>{r.open_time.slice(0, 5)} ~ {r.close_time?.slice(0, 5)}</dd></div>
      )}
      {r.closed_days && (
        <div className="rd-row"><dt>{tr('휴무')}</dt><dd>{tr(r.closed_days)}</dd></div>
      )}
      {/* 가게가 적지 않은 것만 공공 자료와 손님이 알려 준 것을 보여 주고 묻는다 */}
      <HourRows store={r} facts={publicFacts} onJoin={onJoin} />
    </>
  )

  // 예약 주소가 없는 가게는 전화번호·영업시간을 찾아볼 수 있게 지도 검색으로 잇는다
  const second = isSafeUrl(r.naver_url)
    ? { icon: 'calendar', name: tr('예약하기'), open: () => { recordAction('reserve'); openExternalLink(r.naver_url) } }
    : { icon: 'search', name: tr('카카오맵'), open: () => { recordAction('kakaomap'); openPlaceSearch(`${areaParts(r).join(' ')} ${r.store_name}`.trim()) } }

  const sodium = level && { title: tr('나트륨 {label}', { label: tr(level.label) }), text: sodiumLine }
  const canGo = Boolean(r.lat && r.lng)
  const go = () => onDirections(r)
  const board = (
    <>
      <StoreBoard storeId={r.id} onReport={setReporting} showNews={!feedOn} />
      {feedOn && <Suspense fallback={null}><StoreFeed key={r.id} store={r} onJoin={() => onJoin('follow')} /></Suspense>}
      <StorePhoto key={r.id} name={storeName(r.store_name)} facts={publicFacts} />
    </>
  )
  const menu = (
    <>
      <HourAsk store={r} facts={publicFacts} onJoin={onJoin} />
      <MenuBoard store={r} facts={publicFacts} onJoin={onJoin} />
    </>
  )
  // 자주 쓰지 않는 일은 조용한 줄로 둬서 아래 '길찾기'만 눈에 띄게 한다
  const links = (
    <>
      {wide && <ShareStore store={r} address={r.road_name || place} />}
      <button type="button" onClick={second.open}><Icon name={second.icon} size={22} /><span>{second.name}</span><Icon name="chevron-right" size={18} /></button>
      <button type="button" onClick={() => setReporting(true)}><Icon name="flag" size={22} /><span>{tr('정보가 달라요')}</span><Icon name="chevron-right" size={18} /></button>
    </>
  )
  const end = (
    <>
      <p className="rd-note">{tr('음식 그림은 메뉴에 맞춰 고른 그림이에요. 의학적 조언이 아니니 식단은 의료진과 상의해 주세요.')}</p>
      {/* 식당 정보를 다 본 뒤에만 나온다. 아래 버튼을 누르려다 광고를 누르지 않게 간격을 둔다 */}
      {sponsor === 'google' && <SponsorSlot slot={SPONSOR_SLOT_DETAIL} className="rd-sponsor" />}
      {sponsor === 'shop' && <ShopSlot count={3} className="rd-sponsor" />}
    </>
  )
  const close = <button type="button" ref={closeRef} className="dir-close rd-close" onClick={handleClose} aria-label={tr('{store_name} 상세 닫기', { store_name: storeName(r.store_name) })}><Icon name="close" size={22} /></button>

  return (
    <div className={`dir-overlay rd-overlay ${show ? 'open' : ''}`} onClick={wide ? undefined : handleClose}>
      <div
        className="dir-card rd-card"
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rd-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        {wide ? (
          <DetailPanel
            store={r} close={close} board={board} menu={menu} links={links} end={end}
            certs={certs} official={official} sodium={sodium} sodiumTone={sodiumTone} fit={showFit ? fit : null}
            address={address} phone={phone} hours={hours}
            canGo={canGo} onGo={go} onJoin={onJoin}
          />
        ) : (
          <>
            {close}
            {/* 키보드만 쓰는 사람도 내용을 위아래로 넘길 수 있게 초점을 받는다 */}
            <div className="rd-scroll" tabIndex={0} role="region" aria-label={tr('가게 정보')}>
              <div className="rd-body">
                <DetailHead store={r} />
                {board}
                <DetailFacts
                  certs={certs} official={official} address={address} phone={phone} hours={hours}
                  sodium={sodium} sodiumTone={sodiumTone} fit={showFit ? fit : null}
                />
                {menu}
                <StoreStamp store={r} onJoin={onJoin} />
                <div className="m-links">{links}</div>
                {end}
              </div>
            </div>
            <div className="rd-actions rd-actions--share">
              <ShareStore store={r} address={r.road_name || place} button />
              <Button size="lg" disabled={!canGo} onClick={go}><Icon name="navigation" size={20} />{tr('길찾기')}</Button>
            </div>
          </>
        )}
      </div>
      {/* 바깥을 눌러도 상세까지 닫히지 않게 한다 */}
      {reporting && <div onClick={(e) => e.stopPropagation()}><Suspense fallback={null}><StoreReport store={r} about={typeof reporting === 'string' ? reporting : null} onClose={() => setReporting(false)} /></Suspense></div>}
    </div>
  )
}
