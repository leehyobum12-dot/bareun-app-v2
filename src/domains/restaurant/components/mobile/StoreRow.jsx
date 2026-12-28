// domains/restaurant/components/mobile/StoreRow.jsx — 휴대폰 목록의 식당 한 줄 (PC는 RestaurantCard)
import Icon from '@/shared/ui/Icon';
import MenuTags from '@/shared/ui/MenuTags';
import SodiumBadge from '@/shared/ui/SodiumBadge';
import KindTag from '../KindTag';
import VisitorLine from '../VisitorLine';
import StoreThumb from '../StoreThumb';
import { areaParts } from '../../lib/regions';
import { parseCerts } from '@/shared/utils/certs';
import { OFF_LABEL } from '@/shared/utils/storeToday';
import { hasAvoidTagInfo } from '../../lib/avoidTags';
import { formatDistance } from '../../lib/distance';
import { originalName, placeName, storeName, tr } from '@/core/i18n';

export default function StoreRow({ restaurant: r, off = null, photo, visitors, showDistance, healthFilterActive, onOpen, onDirections }) {
  const hasLocation = Boolean(r.lat && r.lng);
  const place = r.emd ? placeName(...areaParts(r), r.emd) : (r.road_name || placeName(r.si));
  const certs = parseCerts(r.certs);
  return (
    <article className="m-row">
      <span className={`m-row-dish${photo ? ' m-row-dish--photo' : ''}`}><StoreThumb store={r} photo={photo} photoClass="m-row-photo" /></span>
      <div className="m-row-body">
        {/* 이름 버튼이 줄 전체를 덮어 어디를 눌러도 상세가 열린다 */}
        <h3><button type="button" className="m-row-link" onClick={() => onOpen(r.id)}>{storeName(r.store_name)}</button></h3>
        {originalName(r.store_name) && <p className="name-ko" lang="ko">{r.store_name}</p>}
        <MenuTags store={r} />
        <p className="m-row-place">
          {showDistance && r.distance_meters != null && <b>{formatDistance(r.distance_meters)} · </b>}{place}
        </p>
        <VisitorLine people={visitors} className="m-row-visit" />
        <div className="m-row-tags">
          {OFF_LABEL[off] && <span className={`na-badge ${off === 'hours' ? 'na-warn' : 'r-card-off'}`}>{tr(OFF_LABEL[off])}</span>}
          {r.est_sodium_mg != null && <SodiumBadge sodium={r.est_sodium_mg} isMeasurable={r.is_measurable} compact />}
          {healthFilterActive && !hasAvoidTagInfo(r) && <span className="na-badge na-unknown">{tr('건강 정보 확인 중')}</span>}
          <KindTag store={r} />
          {certs.length > 0 && <span className="m-row-cert"><Icon name="shield" size={14} />{certs.map((c) => tr(c)).join(' · ')}</span>}
        </div>
      </div>
      <button type="button" className="m-row-go" disabled={!hasLocation} onClick={() => onDirections(r)} aria-label={`${storeName(r.store_name)} ${tr('길찾기')}`}>
        <Icon name="navigation" size={20} />{tr('길찾기')}
      </button>
    </article>
  );
}
