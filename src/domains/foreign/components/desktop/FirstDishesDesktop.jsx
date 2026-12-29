// PC의 외국인 홈: 목록 위에 먼저 맛볼 음식 네 가지를 나란히 두고, 누르면 그 음식의 식당만 본다
import Dish from '@/shared/ui/Dish'
import { lang, tr } from '@/core/i18n'
import { cultureOf } from '../../lib/culture'
import './firstDishes.desktop.css'

export default function FirstDishesDesktop({ onFood }) {
  return (
    <section className="fdd" aria-labelledby="fdd-title">
      <h3 id="fdd-title">{tr('먼저 맛볼 음식')}</h3>
      <div>
        {cultureOf(lang()).dishes.map(({ name, dish, food, note }) => (
          <button key={name} type="button" onClick={() => onFood(food)}>
            <Dish kind={dish} />
            <span><b>{tr(name)}</b><small>{tr(note)}</small></span>
          </button>
        ))}
      </div>
    </section>
  )
}
