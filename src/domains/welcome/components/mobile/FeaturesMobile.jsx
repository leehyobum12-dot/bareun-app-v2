// 핸드폰의 앱 특징: 움직이는 그림을 위에서 아래로. 하나씩 화면에 들어올 때 움직인다
import { tr } from '@/core/i18n'
import FeatureDemo from '../FeatureDemo'
import './features.mobile.css'

export default function FeaturesMobile({ features }) {
  return (
    <section className="wm-features" aria-labelledby="wm-features-title">
      <h2 id="wm-features-title">{tr('이런 것도 할 수 있어요')}</h2>
      <ul>{features.map((feature) => <FeatureDemo key={feature.kind} {...feature} />)}</ul>
    </section>
  )
}
