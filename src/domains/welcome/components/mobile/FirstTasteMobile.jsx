// 핸드폰의 외국어 소개: 그 언어의 손님이 먼저 볼 음식 네 가지를 한 줄로
import Dish from '@/shared/ui/Dish'
import { tr } from '@/core/i18n'

export default function FirstTasteMobile({ dishes }) {
  return (
    <section className="wm-taste" aria-labelledby="wm-taste-title">
      <h2 id="wm-taste-title">{tr('먼저 맛볼 음식')}</h2>
      <ul>{dishes.map(({ name, dish }) => <li key={name}><Dish kind={dish} />{tr(name)}</li>)}</ul>
    </section>
  )
}
