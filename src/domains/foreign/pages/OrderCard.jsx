// 한국어 주문 카드 (/order): 고른 문장을 한국어로 크게 보여 주어 직원에게 휴대폰을 내민다
// 고른 문장은 이 화면에만 있고 저장하거나 보내지 않는다. 못 먹는 음식은 건강이나 종교를 드러낼 수 있기 때문이다
import { useState } from 'react'
import PickFrame from '@/domains/picks/components/PickFrame'
import Icon from '@/shared/ui/Icon'
import { lang, tr } from '@/core/i18n'
import LocalTips from '../components/LocalTips'
import { cultureOf, orderPhrases } from '../lib/culture'
import { PHRASES, toggle } from '../lib/order'
import '../components/foreign.css'

export default function OrderCard() {
  const [chosen, setChosen] = useState([PHRASES[0]])
  return (
    <PickFrame title={tr('한국어로 주문하기')}>
      <section className="fr-card" aria-labelledby="fr-show" aria-live="polite">
        <h2 id="fr-show">{tr('직원에게 이 화면을 보여 주세요')}</h2>
        {chosen.map((phrase) => <p key={phrase} lang="ko">{phrase}</p>)}
        {chosen.length === 0 && <p className="fr-empty">{tr('아래에서 문장을 골라 주세요')}</p>}
      </section>
      <section className="fr-part" aria-labelledby="fr-say">
        <h2 id="fr-say">{tr('무엇을 말할까요?')}</h2>
        <div className="fr-phrases">
          {orderPhrases(PHRASES, cultureOf(lang()).phrases).map((phrase) => (
            <button key={phrase} type="button" aria-pressed={chosen.includes(phrase)} onClick={() => setChosen((now) => toggle(now, phrase))}>
              {tr(phrase)}{chosen.includes(phrase) && <Icon name="check" size={20} />}
            </button>
          ))}
        </div>
      </section>
      <p className="fr-note">{tr('고른 문장은 저장하지 않아요. 알레르기가 있으면 드시기 전에 직원에게 꼭 확인해 주세요.')}</p>
      <LocalTips />
    </PickFrame>
  )
}
