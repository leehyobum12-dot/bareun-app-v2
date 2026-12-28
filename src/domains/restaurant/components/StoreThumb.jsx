// domains/restaurant/components/StoreThumb.jsx — 목록 카드의 사진 자리: 사장님이 올린 사진, 없으면 음식 그림
import { useState } from 'react'
import Dish from '@/shared/ui/Dish'

/**
 * photo: useCovers()의 주소. 없거나 못 불러오면 음식 그림을 보여 준다
 * - 사진은 꾸밈이라 alt를 비운다. 가게 이름은 바로 옆 제목이 읽어 준다
 */
export default function StoreThumb({ store, photo, photoClass, dishClass }) {
  const [failed, setFailed] = useState(false)
  if (photo && !failed) {
    return <img className={photoClass} src={photo} alt="" width="120" height="120" loading="lazy" decoding="async" draggable="false" onError={() => setFailed(true)} />
  }
  return <Dish store={store} className={dishClass} />
}
