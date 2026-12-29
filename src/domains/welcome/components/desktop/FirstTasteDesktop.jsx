// PC의 외국어 소개: 그 언어의 손님이 먼저 볼 음식 네 가지를 설명과 함께 카드로
import Dish from '@/shared/ui/Dish'
import { tr } from '@/core/i18n'

export default function FirstTasteDesktop({ dishes }) {
  return (
    <section className="wd-taste" aria-labelledby="wd-taste-title">
      <h2 id="wd-taste-title">{tr('먼저 맛볼 음식')}</h2>
      <ul>
        {dishes.map(({ name, dish, note }) => (
          <li key={name}><Dish kind={dish} /><div><b>{tr(name)}</b><span lang="ko">{name}</span><small>{tr(note)}</small></div></li>
        ))}
      </ul>
    </section>
  )
}
