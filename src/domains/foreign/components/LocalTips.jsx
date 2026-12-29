// domains/foreign/components/LocalTips.jsx — 손님이 익숙한 식사 방식과 다를 수 있는 한국 식당의 모습
import Icon from '@/shared/ui/Icon'
import { lang, tr } from '@/core/i18n'
import { cultureOf } from '../lib/culture'
import './foreign.css'

export default function LocalTips() {
  return (
    <section className="fr-part" aria-labelledby="fr-tips">
      <h3 id="fr-tips">{tr('한국 식당에서는')}</h3>
      <ul className="fr-tips">
        {cultureOf(lang()).tips.map(({ icon, text }) => <li key={text}><Icon name={icon} size={22} />{tr(text)}</li>)}
      </ul>
    </section>
  )
}
