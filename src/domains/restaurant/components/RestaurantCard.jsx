// domains/restaurant/components/RestaurantCard.jsx — PC 목록의 식당 카드 (휴대폰은 mobile/StoreRow)
import Button from '@/shared/ui/Button';
import CertBadge from '@/shared/ui/CertBadge';
import Icon from '@/shared/ui/Icon';
import MenuTags from '@/shared/ui/MenuTags';
import SodiumBadge from '@/shared/ui/SodiumBadge';
import KindTag from './KindTag';
import VisitorLine from './VisitorLine';
import StoreThumb from './StoreThumb';
import { areaParts } from '../lib/regions';
import { parseCerts } from '@/shared/utils/certs';
import { OFF_LABEL } from '@/shared/utils/storeToday';
import { hasAvoidTagInfo } from '../lib/avoidTags';
import { originalName, placeName, storeName, tr } from '@/core/i18n';
import { formatDistance } from '../lib/distance';

/** onPoint(id | null): 마우스를 올리거나 키보드로 들어오면 그 식당, 벗어나면 null. 지도가 그 핀을 키워 보여 준다 (PC) */
export default function RestaurantCard({ restaurant: r, off = null, photo, visitors, showDistance, healthFilterActive, onOpen, onDirections, onPoint }) {
  const hasLocation = Boolean(r.lat && r.lng);
  const point = onPoint && hasLocation ? { onMouseEnter: () => onPoint(r.id), onMouseLeave: () => onPoint(null), onFocus: () => onPoint(r.id), onBlur: () => onPoint(null) } : null;
  return (
    <article className={`card card-hover r-card${photo ? ' r-card--photo' : ''}`} {...point}>
      <StoreThumb store={r} photo={photo} photoClass="r-card-photo" dishClass="r-card-dish" />

      {/* 이름 버튼이 카드 전체를 덮어 어디를 눌러도 상세가 열린다 */}
      <div className="r-card-body">
        <h3>
          <button type="button" className="r-card-link" onClick={() => onOpen(r.id)}>{storeName(r.store_name)}</button>
          {originalName(r.store_name) && <small className="name-ko" lang="ko">{r.store_name}</small>}
        </h3>
        <MenuTags store={r} />
        <p className="r-card-addr">
          {r.emd ? placeName(...areaParts(r), r.emd) : (r.road_name || placeName(r.si))}
          {/* 거리는 내 위치를 켰을 때만 안다 */}
          {showDistance && r.distance_meters != null && <b className="r-card-dist"> · {formatDistance(r.distance_meters)}</b>}
        </p>
        <VisitorLine people={visitors} className="r-card-visit" />
      </div>

      <div className="r-card-foot">
        <div className="r-card-badges">
          {OFF_LABEL[off] && <span className={`na-badge ${off === 'hours' ? 'na-warn' : 'r-card-off'}`}><span className="dot" />{tr(OFF_LABEL[off])}</span>}
          <SodiumBadge sodium={r.est_sodium_mg} isMeasurable={r.is_measurable} compact />
          {healthFilterActive && !hasAvoidTagInfo(r) && (
            <span className="na-badge na-unknown"><span className="dot" />{tr('건강 정보 확인 중')}</span>
          )}
          <KindTag store={r} />
          {parseCerts(r.certs).map((c) => <CertBadge key={c} cert={c} />)}
        </div>
        {/* 카드 덮개보다 위에 둬서 따로 눌린다. 예약은 상세에서 */}
        <Button className="r-card-btn" size="sm" disabled={!hasLocation} onClick={() => hasLocation && onDirections(r)}>
          <Icon name="navigation" size={16} />{tr('길찾기')}
        </Button>
      </div>
    </article>
  );
}
