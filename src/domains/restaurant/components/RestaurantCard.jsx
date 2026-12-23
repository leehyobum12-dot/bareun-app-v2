// domains/restaurant/components/RestaurantCard.jsx — 목록의 식당 카드
import Button from '@/shared/ui/Button';
import CertBadge from '@/shared/ui/CertBadge';
import Dish from '@/shared/ui/Dish';
import Icon from '@/shared/ui/Icon';
import SodiumBadge from '@/shared/ui/SodiumBadge';
import { districtOf } from '@/shared/constants/region';
import { parseCerts } from '@/shared/utils/certs';
import { OFF_LABEL } from '@/shared/utils/storeToday';
import { dishKind } from '@/shared/utils/dish';
import { hasAvoidTagInfo } from '../lib/avoidTags';
import { menuName, originalName, placeName, storeName, tr } from '@/core/i18n';

// 음식 그림이 잘 보이는 바탕색. 같은 종류의 음식은 늘 같은 색이다
const PLATE = {
  salad: 'leaf', fish: 'leaf', sushi: 'leaf',
  meat: 'peach', snack: 'peach', cafe: 'peach',
  porridge: 'butter', noodle: 'butter', pasta: 'butter',
};

const formatDistance = (m) => (m < 1000 ? `${Math.round(m)}m` : `${(m / 1000).toFixed(1)}km`);

export default function RestaurantCard({ restaurant: r, off = null, index = 0, showDistance, healthFilterActive, onOpen, onDirections }) {
  const hasLocation = Boolean(r.lat && r.lng);
  return (
    <article
      className={`card card-hover r-card r-card--${PLATE[dishKind(r)] ?? 'amber'} reveal`}
      style={{ '--d': `${Math.min(index, 8) * 45}ms` }}
    >
      <Dish store={r} className="r-card-dish" />

      {/* 이름 버튼이 카드 전체를 덮어 어디를 눌러도 상세가 열린다 */}
      <div className="r-card-body">
        <h3>
          <button type="button" className="r-card-link" onClick={() => onOpen(r.id)}>{storeName(r.store_name)}</button>
          {originalName(r.store_name) && <small className="name-ko" lang="ko">{r.store_name}</small>}
        </h3>
        {r.main_menu && <p className="r-card-menu">{menuName(r.main_menu)}</p>}
        <p className="r-card-addr">
          {r.emd ? placeName(districtOf(r), r.emd) : (r.road_name || r.si)}
          {/* 거리는 내 위치를 켰을 때만 안다 */}
          {showDistance && r.distance_meters != null && <b className="r-card-dist"> · {formatDistance(r.distance_meters)}</b>}
        </p>
      </div>

      <div className="r-card-foot">
        <div className="r-card-badges">
          {OFF_LABEL[off] && <span className={`na-badge ${off === 'hours' ? 'na-warn' : 'r-card-off'}`}><span className="dot" />{tr(OFF_LABEL[off])}</span>}
          <SodiumBadge sodium={r.est_sodium_mg} isMeasurable={r.is_measurable} compact />
          {healthFilterActive && !hasAvoidTagInfo(r) && (
            <span className="na-badge na-unknown"><span className="dot" />{tr('건강 정보 확인 중')}</span>
          )}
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
