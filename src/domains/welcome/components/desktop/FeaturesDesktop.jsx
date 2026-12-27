// PC의 앱 특징: 움직이는 그림 셋을 나란히. 한꺼번에 움직이면 눈이 갈 곳을 잃어 왼쪽부터 차례로 시작한다
import { tr } from '@/core/i18n'
import FeatureDemo from '../FeatureDemo'
import './features.desktop.css'

const TURN = 1.5 // 초

export default function FeaturesDesktop({ features }) {
  return (
    <section className="wd-features" aria-labelledby="wd-features-title">
      <h2 id="wd-features-title">{tr('이런 것도 할 수 있어요')}</h2>
      <ul>{features.map((feature, i) => <FeatureDemo key={feature.kind} {...feature} wait={i * TURN} />)}</ul>
    </section>
  )
}
