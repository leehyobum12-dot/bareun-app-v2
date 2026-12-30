// 핸드폰의 외국인 홈 '한국에서': 먼저 맛볼 음식 하나를 상에 올려 크게 보여 준다
import { Soban } from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import { tr } from '@/core/i18n'
import './firstDish.mobile.css'

export default function FirstDishMobile({ dish: { name, dish, food, note }, onFood }) {
  return (
    <section className="fdm" aria-labelledby="fdm-name">
      <Soban kind={dish} />
      <div>
        <p>{tr('먼저 맛볼 음식')}</p>
        <h3 id="fdm-name">{tr(name)} <span lang="ko">{name}</span></h3>
        <p>{tr(note)}</p>
        <button type="button" onClick={() => onFood(food)}>{tr('{food} 식당 보기', { food: tr(food) })}<Icon name="chevron-right" size={18} /></button>
      </div>
    </section>
  )
}
