// domains/foreign/components/Abroad.jsx — 여행 전: 사는 곳 가까이의 한식당과 알아 둘 음식
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import { recordAction } from '@/core/lib/usage'
import { openExternalLink } from '@/core/utils/openLink'
import { isTranslated, lang, tr } from '@/core/i18n'
import { CITIES, KINDS, mapUrl } from '../lib/abroad'
import { cultureOf } from '../lib/culture'
import { useCity } from '../lib/trip'
import LocalTips from './LocalTips'
import OrderLink from './OrderLink'
import './foreign.css'

export default function Abroad() {
  const [city, setCity] = useCity()
  const { dishes } = cultureOf(lang())
  const find = (store) => {
    recordAction('directions')
    openExternalLink(mapUrl(store, city))
  }
  return (
    <>
      <section className="fr-part" aria-labelledby="fr-abroad">
        <div className="fr-title">
          <h3 id="fr-abroad">{tr('해외 한식당')}</h3>
          <label className="fr-city">
            <Icon name="map-pin" size={18} />
            <select value={city.id} onChange={(e) => setCity(e.target.value)} aria-label={tr('도시')}>
              {CITIES.map((c) => <option key={c.id} value={c.id}>{tr(c.name)}</option>)}
            </select>
          </label>
        </div>
        <ul className="fr-stores">
          {city.stores.map((store) => (
            <li key={store.name}>
              <span className="fr-dish"><Dish kind={KINDS[store.kind].dish} /></span>
              <div>
                <h4 lang="en">{store.name}</h4>
                <p>{tr(KINDS[store.kind].name)}</p>
                <p className="fr-mark"><Icon name="shield" size={15} />{tr('한국 정부가 지정한 식당')}</p>
              </div>
              <button type="button" onClick={() => find(store)} aria-label={tr('{name} 지도에서 보기', { name: store.name })}><Icon name="navigation" size={20} /></button>
            </li>
          ))}
        </ul>
        <p className="fr-note">{tr('농림축산식품부와 한식진흥원이 지정한 해외 우수 한식당이에요. 가기 전에 문을 여는지 확인해 주세요. 지도는 구글 지도로 열려요.')}</p>
      </section>
      <section className="fr-part" aria-labelledby="fr-dishes">
        <h3 id="fr-dishes">{tr('알아 두면 좋은 음식')}</h3>
        <ul className="fr-dishes">
          {dishes.map(({ name, dish, note }) => (
            <li key={name}>
              <Dish kind={dish} />
              <div><b>{tr(name)}</b>{isTranslated() && <span lang="ko">{name}</span>}<small>{tr(note)}</small></div>
            </li>
          ))}
        </ul>
      </section>
      <LocalTips />
      <OrderLink />
    </>
  )
}
