import Dish from '@/shared/ui/Dish'
import MenuTags from '@/shared/ui/MenuTags'
import Icon from '@/shared/ui/Icon'
import { officialCerts } from '@/shared/utils/certs'
import { areaParts } from '@/domains/restaurant/lib/regions'
import { OFF_LABEL } from '@/shared/utils/storeToday'
import { formatDistance } from '@/domains/restaurant/lib/distance'
import { originalName, placeName, storeName, tr } from '@/core/i18n'

/** 그림, 이름, 메뉴, 동네, 인증. 뽑기 카드와 투표 카드가 함께 쓴다. off는 useOffToday가 준 오늘의 상태 */
export default function PickStore({ store: s, distance = null, off }) {
  const certs = officialCerts(s.certs)
  return (
    <>
      <span className="pk-dish"><Dish store={s} /></span>
      <span className="pk-text">
        <strong>{storeName(s.store_name)}</strong>
        {originalName(s.store_name) && <span className="name-ko" lang="ko">{s.store_name}</span>}
        {OFF_LABEL[off] && <span className="off-today">{tr(OFF_LABEL[off])}</span>}
        <MenuTags store={s} />
        <span className="pk-place">{distance != null && <b>{formatDistance(distance)} · </b>}{placeName(...areaParts(s), s.emd)}</span>
        {certs.length > 0 && <span className="pk-cert"><Icon name="shield" size={14} />{certs.map((c) => tr(c)).join(' · ')}</span>}
      </span>
    </>
  )
}
