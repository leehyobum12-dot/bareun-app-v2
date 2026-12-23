// domains/restaurant/components/mobile/DetailHead.jsx — 휴대폰 가게 상세의 머리 (PC는 큰 그림을 쓴다)
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'

/** 이름, 메뉴, 주소를 첫 화면에서 한 번에 보이게 모은다 */
export default function DetailHead({ store, address }) {
  return (
    <header className="m-detail-head">
      <span className="m-detail-dish"><Dish store={store} /></span>
      <div>
        <h2 id="rd-title" className="rd-title">{store.store_name}</h2>
        <p className="rd-sub">{[store.main_menu, store.biz_type].filter(Boolean).join(' · ')}</p>
      </div>
      {address && <p className="m-detail-addr"><Icon name="map-pin" size={18} />{address}</p>}
    </header>
  )
}
