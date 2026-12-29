// domains/foreign/components/InKorea.jsx — 한국에서: 음식을 고르거나 보는 지역의 식당 몇 곳을 바로 본다
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import { lang, tr } from '@/core/i18n'
import { cultureOf } from '../lib/culture'
import LocalTips from './LocalTips'
import FirstDishMobile from './mobile/FirstDishMobile'
import OrderLink from './OrderLink'
import './foreign.css'

/** title: 식당 목록의 제목, onAll: 목록 전체 보기(없으면 단추를 숨긴다), children: 식당 줄이나 안내 */
export default function InKorea({ title, onFood, onAll, children }) {
  const { dishes, foods } = cultureOf(lang())
  return (
    <>
      <FirstDishMobile dish={dishes[0]} onFood={onFood} />
      <nav className="fr-foods" aria-label={tr('음식')}>
        {foods.map(({ name, dish }) => (
          <button key={name} type="button" onClick={() => onFood(name)}><Dish kind={dish} />{tr(name)}</button>
        ))}
      </nav>
      <section className="fr-part">
        {title && <div className="fr-title">
          <h3>{title}</h3>
          {onAll && <button type="button" className="fr-all" onClick={onAll}>{tr('전체 보기')}<Icon name="chevron-right" size={18} /></button>}
        </div>}
        <div className="fr-near">{children}</div>
      </section>
      <OrderLink />
      <LocalTips />
    </>
  )
}
