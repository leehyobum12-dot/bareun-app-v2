import { lazy, Suspense, useRef, useState } from 'react'
import Button from '@/shared/ui/Button'
import CertBadge from '@/shared/ui/CertBadge'
import { officialCerts, parseCerts } from '@/shared/utils/certs'
import { sodiumDailyPercent, sodiumLevel } from '@/shared/utils/sodium'
import { Soban } from '@/shared/ui/Dish'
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
import MenuBoard from './MenuBoard'
import FactRow from './FactRow'
import DetailHead from './mobile/DetailHead'
import DetailFacts from './mobile/DetailFacts'
import KindTag from './KindTag'
import StoreStamp from '@/domains/stamps/components/StoreStamp'
import { areaParts } from '../lib/regions'
import { factLines } from '../lib/facts'
import { useStoreBoard } from '../hooks/useStoreBoard'
import { bizName, isTranslated, locale, originalName, placeName, storeName, tr } from '@/core/i18n'

const StoreReport = lazy(() => import('@/domains/support/components/StoreReport'))

/* 전화번호 → tel: 링크 (숫자와 + 만 남김) */
const toTelHref = (phone) => {
  const digits = String(phone).replace(/[^\d+]/g, '')
  return digits ? `tel:${digits}` : null
}

/*
 * 가게 상세 모달
 * - 라우트 페이지 대신 모달로 상세 제공 (주소는 /r/:storeId)
 * - 휴대폰은 아래에서 올라오는 창(Home.mobile.css), 넓은 화면은 목록 자리에 놓이는 옆 창(Home.css)
 * - 맨 위 칸(공공 지정·나트륨·내 건강 조건)은 이 식당을 골라도 되는지 판단할 근거다.
 *   앱이 안전을 보증하는 것처럼 보이지 않게, 확인된 사실과 모르는 것만 적는다.
 */
export default function RestaurantDetailModal({ restaurant: r, onClose, onDirections, onJoin, avoidTags = null, diseases = [], sponsor = null }) {
  const [show, handleClose] = useSlideSheet(onClose)
  const wide = useMediaQuery(WIDE_SCREEN)

  const cardRef = useRef(null)
  const closeRef = useRef(null)
  const [reporting, setReporting] = useState(false)
  useModalA11y(cardRef, handleClose, { initialFocusRef: closeRef, visible: show })

  const publicFacts = useStoreBoard(r.id)?.facts
  const certs = parseCerts(r.certs)
  const official = officialCerts(r.certs)
  const level = sodiumLevel(r.est_sodium_mg)
  const sodiumText = level && `${r.is_measurable ? '' : tr('추정 ')}${Number(r.est_sodium_mg).toLocaleString(locale())}mg`
  const fit = healthFit(r, avoidTags, diseases)
  const telHref = r.phone ? toTelHref(r.phone) : null
  const hasLocation = Boolean(r.lat && r.lng)
  const place = placeName(...areaParts(r), r.emd)
  // 도로명 주소는 택시와 지도 앱에 그대로 보여 줄 수 있게 한국어로 둔다
  const address = isTranslated() && r.road_name ? <>{place}<span className="name-ko" lang="ko">{r.road_name}</span></> : r.road_name || place

  const sodiumTone = { 'na-safe': 'good', 'na-danger': 'warn' }[level?.cls] ?? 'none'
  const showFit = HEALTH_INPUT_ENABLED || diseases?.length > 0
  const facts = [
    { icon: 'shield', title: tr('공공 지정'), text: official.length ? tr('{official}개 확인', { official: official.length }) : tr('확인된 정보 없음'), tone: official.length ? 'good' : 'none' },
    { icon: 'drop', title: level ? tr('나트륨 {label}', { label: tr(level.label) }) : tr('나트륨'), text: sodiumText ?? tr('정보 없음'), tone: sodiumTone },
    ...(showFit ? [{ icon: 'heart', title: tr('내 건강 조건'), text: fit.text, tone: fit.tone }] : []),
  ]

  const sodiumLine = level && `${sodiumText} · ${tr('하루 권고량의 약 {percent}%', { percent: sodiumDailyPercent(r.est_sodium_mg) })}${r.is_measurable ? tr(' (실측)') : tr(' (공공데이터 추정치로 실제와 다를 수 있어요)')}`
  const phone = r.phone && (telHref
    ? <a className="rd-tel" href={telHref} onClick={() => recordAction('call')} aria-label={tr('{store_name}에 전화 걸기 {phone}', { store_name: storeName(r.store_name), phone: r.phone })}>{r.phone}</a>
    : r.phone)
  const hasHours = r.open_time || r.closed_days || factLines(publicFacts?.hours).length > 0 || factLines(publicFacts?.closed_days).length > 0
  const hours = hasHours && (
    <>
      {r.open_time && (
        <div className="rd-row"><dt>{tr('영업시간')}</dt><dd>{r.open_time.slice(0, 5)} ~ {r.close_time?.slice(0, 5)}</dd></div>
      )}
      {r.closed_days && (
        <div className="rd-row"><dt>{tr('휴무')}</dt><dd>{tr(r.closed_days)}</dd></div>
      )}
      {/* 가게가 적은 시간이 없을 때만 공공 자료를 보여 준다 */}
      {!r.open_time && <FactRow title={tr('영업시간')} text={publicFacts?.hours} note={tr('한국관광공사 자료예요. 가기 전에 전화로 확인해 주세요.')} />}
      {!r.open_time && !r.closed_days && <FactRow title={tr('휴무')} text={publicFacts?.closed_days} />}
    </>
  )

  // 예약 주소가 없는 가게는 전화번호·영업시간을 찾아볼 수 있게 지도 검색으로 잇는다
  const second = isSafeUrl(r.naver_url)
    ? { icon: 'calendar', name: tr('예약하기'), open: () => { recordAction('reserve'); openExternalLink(r.naver_url) } }
    : { icon: 'search', name: tr('카카오맵'), open: () => { recordAction('kakaomap'); openPlaceSearch(`${areaParts(r).join(' ')} ${r.store_name}`.trim()) } }

  return (
    <div className={`dir-overlay rd-overlay ${show ? 'open' : ''}`} onClick={handleClose}>
      <div
        className="dir-card rd-card"
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rd-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" ref={closeRef} className="dir-close rd-close" onClick={handleClose} aria-label={tr('{store_name} 상세 닫기', { store_name: storeName(r.store_name) })}><Icon name="close" size={22} /></button>

        {/* 키보드만 쓰는 사람도 내용을 위아래로 넘길 수 있게 초점을 받는다 */}
        <div className="rd-scroll" tabIndex={0} role="region" aria-label={tr('가게 정보')}>
          {wide && <div className="rd-hero"><Soban store={r} /></div>}

          <div className="rd-body">
            {wide ? (
              <>
                <h2 id="rd-title" className="rd-title">{storeName(r.store_name)}</h2>
                {originalName(r.store_name) && <p className="name-ko" lang="ko">{r.store_name}</p>}
                {(r.biz_type || r.store_kind) && <p className="rd-sub">{bizName(r.biz_type)}<KindTag store={r} /></p>}
              </>
            ) : <DetailHead store={r} />}

            <StoreBoard storeId={r.id} onReport={() => setReporting('news')} />

            {wide ? (
              <>
                <ul className="rd-facts" style={{ '--facts': facts.length }}>
                  {facts.map((f) => (
                    <li key={f.icon} className={`rd-fact rd-fact--${f.tone}`}>
                      <span className="rd-fact-ic"><Icon name={f.icon} size={22} /></span>
                      <strong>{f.title}</strong>
                      <span>{f.text}</span>
                    </li>
                  ))}
                </ul>
                {certs.length > 0 && <div className="rd-certs">{certs.map(c => <CertBadge key={c} cert={c} />)}</div>}
              </>
            ) : (
              <DetailFacts
                certs={certs} official={official} address={address} phone={phone} hours={hours}
                sodium={level && { title: tr('나트륨 {label}', { label: tr(level.label) }), text: sodiumLine }} sodiumTone={sodiumTone}
                fit={showFit ? fit : null}
              />
            )}

            <MenuBoard store={r} facts={publicFacts} onJoin={onJoin} />

            <StoreStamp store={r} onJoin={onJoin} />

            {wide ? (
              <>
                {/* 상세 필드 — 방어적 렌더링 (없는 필드는 행 자체가 안 보임) */}
                <dl className="rd-list">
                  {level && <div className="rd-row"><dt>{tr('나트륨')}</dt><dd>{sodiumLine}</dd></div>}
                  {address && <div className="rd-row"><dt>{tr('주소')}</dt><dd>{address}</dd></div>}
                  {phone && <div className="rd-row"><dt>{tr('연락처')}</dt><dd>{phone}</dd></div>}
                  {hours}
                </dl>
                <button type="button" className="rd-report" onClick={() => setReporting(true)}><Icon name="flag" size={18} />{tr('정보가 달라요')}</button>
              </>
            ) : (
              // 자주 쓰지 않는 일은 조용한 줄로 둬서 아래 '길찾기' 하나만 눈에 띄게 한다
              <div className="m-links">
                <button type="button" onClick={second.open}><Icon name={second.icon} size={22} /><span>{second.name}</span><Icon name="chevron-right" size={18} /></button>
                <button type="button" onClick={() => setReporting(true)}><Icon name="flag" size={22} /><span>{tr('정보가 달라요')}</span><Icon name="chevron-right" size={18} /></button>
              </div>
            )}
            <p className="rd-note">{tr('음식 그림은 메뉴에 맞춰 고른 그림이에요. 의학적 조언이 아니니 식단은 의료진과 상의해 주세요.')}</p>
            {/* 식당 정보를 다 본 뒤에만 나온다. 아래 버튼을 누르려다 광고를 누르지 않게 간격을 둔다 */}
            {sponsor === 'google' && <SponsorSlot slot={SPONSOR_SLOT_DETAIL} className="rd-sponsor" />}
            {sponsor === 'shop' && <ShopSlot count={3} className="rd-sponsor" />}
          </div>
        </div>

        <div className="rd-actions">
          {wide && <Button variant="soft" size="lg" onClick={second.open}><Icon name={second.icon} size={20} />{second.name}</Button>}
          <Button size="lg" disabled={!hasLocation} onClick={() => hasLocation && onDirections(r)}>
            <Icon name="navigation" size={20} />{tr('길찾기')}
          </Button>
        </div>
      </div>
      {/* 바깥을 눌러도 상세까지 닫히지 않게 한다 */}
      {reporting && <div onClick={(e) => e.stopPropagation()}><Suspense fallback={null}><StoreReport store={r} news={reporting === 'news'} onClose={() => setReporting(false)} /></Suspense></div>}
    </div>
  )
}
