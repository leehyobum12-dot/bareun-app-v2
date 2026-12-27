// 핸드폰의 앱 특징: 움직이는 그림을 위에서 아래로. 하나씩 화면에 들어올 때 움직인다
import { useId } from 'react'
import FeatureDemo from '../FeatureDemo'
import './features.mobile.css'

export default function FeaturesMobile({ title, sub, features, children }) {
  const id = useId()
  return (
    <section className="wm-features" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {sub && <p>{sub}</p>}
      <ul>{features.map((feature) => <FeatureDemo key={feature.kind} {...feature} />)}</ul>
      {children}
    </section>
  )
}
