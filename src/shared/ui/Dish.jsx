// shared/ui/Dish.jsx — 위에서 내려다본 음식 그림 (장식용)
import { DISH_SRC, dishKind } from '@/shared/utils/dish'
import soban from '@/shared/assets/dishes/soban.svg'

export default function Dish({ store, kind, className = '' }) {
  return <img className={`dish ${className}`} src={DISH_SRC[kind ?? dishKind(store)]} alt="" width="200" height="200" draggable="false" />
}

/** 소반 위에 음식을 올린 큰 그림 — 상세·로그인 화면 */
export function Soban({ store, kind, className = '' }) {
  return (
    <div className={`soban ${className}`} aria-hidden="true">
      <img src={soban} alt="" width="400" height="400" draggable="false" />
      <Dish store={store} kind={kind} />
    </div>
  )
}
