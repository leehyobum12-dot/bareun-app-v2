// domains/restaurant/components/mobile/DetailHead.jsx — 휴대폰 가게 상세의 머리 (PC는 큰 그림을 쓴다)
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import { bizName, menuName, originalName, storeName } from '@/core/i18n'

/** 이름, 메뉴, 주소를 첫 화면에서 한 번에 보이게 모은다 */
export default function DetailHead({ store, address }) {
  return (
    <header className="m-detail-head">
      <span className="m-detail-dish"><Dish store={store} /></span>
      <div>
        <h2 id="rd-title" className="rd-title">{storeName(store.store_name)}</h2>
        {originalName(store.store_name) && <p className="name-ko" lang="ko">{store.store_name}</p>}
        <p className="rd-sub">{[menuName(store.main_menu), bizName(store.biz_type)].filter(Boolean).join(' · ')}</p>
        {store.main_menu && originalName(store.store_name) && <p className="name-ko" lang="ko">{store.main_menu}</p>}
      </div>
      {address && <p className="m-detail-addr"><Icon name="map-pin" size={18} /><span>{address}</span></p>}
    </header>
  )
}
