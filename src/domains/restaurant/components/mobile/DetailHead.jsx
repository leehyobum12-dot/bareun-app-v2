// domains/restaurant/components/mobile/DetailHead.jsx — 휴대폰 가게 상세의 머리 (PC는 큰 그림을 쓴다)
import Dish from '@/shared/ui/Dish'
import KindTag from '../KindTag'
import { bizName, originalName, storeName } from '@/core/i18n'

/** 이름과 업종을 첫 화면에서 한 번에 보이게 모은다 */
export default function DetailHead({ store }) {
  return (
    <header className="m-detail-head">
      <span className="m-detail-dish"><Dish store={store} /></span>
      <div>
        <h2 id="rd-title" className="rd-title">{storeName(store.store_name)}</h2>
        {originalName(store.store_name) && <p className="name-ko" lang="ko">{store.store_name}</p>}
        {(store.biz_type || store.store_kind) && <p className="rd-sub">{bizName(store.biz_type)}<KindTag store={store} /></p>}
      </div>
    </header>
  )
}
