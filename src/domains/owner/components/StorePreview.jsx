// 손님에게 보이는 우리 가게 모습
import CertBadge from '@/shared/ui/CertBadge'
import Icon from '@/shared/ui/Icon'
import SodiumBadge from '@/shared/ui/SodiumBadge'
import { districtOf } from '@/shared/constants/region'
import { parseCerts } from '@/shared/utils/certs'

export default function StorePreview({ store }) {
  return (
    <article className="card desk-card ow-store">
      <h2>{store.is_verified ? '손님에게 보이는 우리 가게' : '승인되면 손님에게 이렇게 보여요'}</h2>
      <div>
        <div className="ow-store-name"><h3>{store.store_name}</h3><span className="ow-store-tag">{districtOf(store) || '제주'}</span></div>
        <p className="ow-store-addr"><Icon name="map-pin" size={16} />{store.road_name || `${store.si} ${store.emd}`}</p>
        <p className="ow-store-menu"><Icon name="utensils" size={16} />{store.main_menu || '대표 메뉴를 등록해 주세요.'}</p>
      </div>
      <div className="ow-store-badges">
        <SodiumBadge sodium={store.est_sodium_mg} isMeasurable={store.is_measurable} />
        {parseCerts(store.certs).map((c) => <CertBadge key={c} cert={c} />)}
        <span className="ow-store-tag">{store.biz_type}</span>
      </div>
    </article>
  )
}
