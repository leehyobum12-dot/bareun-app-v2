// PC의 앱 특징: 움직이는 그림 셋을 나란히. 한꺼번에 움직이면 눈이 갈 곳을 잃어 왼쪽부터 차례로 시작한다
import { useId } from 'react'
import FeatureDemo from '../FeatureDemo'
import './features.desktop.css'

const TURN = 1.5 // 초

export default function FeaturesDesktop({ title, sub, features, children }) {
  const id = useId()
  return (
    <section className="wd-features" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {sub && <p>{sub}</p>}
      <ul>{features.map((feature, i) => <FeatureDemo key={feature.kind} {...feature} wait={i * TURN} />)}</ul>
      {children}
    </section>
  )
}
