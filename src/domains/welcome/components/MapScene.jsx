// 지도 위에서 인증 식당을 찾아 길을 따라가는 그림 (장식). 핸드폰과 PC는 view로 보이는 부분만 다르게 자른다
import { DISH_SRC } from '@/shared/utils/dish'
import soban from '@/shared/assets/dishes/soban.svg'
import map from '../assets/map.svg'
import './MapScene.css'

const PINS = [
  { kind: 'noodle', x: 318, y: 118 },
  { kind: 'fish', x: 566, y: 158 },
  { kind: 'rice', x: 120, y: 330 },
  { kind: 'salad', x: 612, y: 452 },
  { kind: 'meat', x: 300, y: 560 },
]
const GOAL = { x: 432, y: 284, r: 104 }
const ROUTE = 'M150 456C200 466 230 458 260 450S350 414 404 407C424 404 428 396 430 372'

/** dishes: 외국어 화면에서 먼저 보여 줄 음식 그림. 첫 그림은 상 위에, 나머지는 핀에 놓는다 */
export default function MapScene({ view, dishes, className = '' }) {
  const [goal, ...others] = dishes ?? ['soup']
  return (
    <svg className={`wc-scene ${className}`} viewBox={view} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <image href={map} width="720" height="640" />
      <path className="wc-route-edge" d={ROUTE} pathLength="1" />
      <path className="wc-route" d={ROUTE} pathLength="1" />
      <circle className="wc-here-edge" cx="150" cy="456" r="17" />
      <circle className="wc-here" cx="150" cy="456" r="11" />
      {PINS.map(({ kind, x, y }, i) => (
        <g key={kind}>
          <circle className="wc-pin" cx={x} cy={y} r="35" />
          <image href={DISH_SRC[others[i] ?? kind]} x={x - 31} y={y - 31} width="62" height="62" />
        </g>
      ))}
      <image href={soban} x={GOAL.x - GOAL.r} y={GOAL.y - GOAL.r} width={GOAL.r * 2} height={GOAL.r * 2} />
      <image href={DISH_SRC[goal]} x={GOAL.x - 62} y={GOAL.y - 54} width="124" height="124" />
      <g className="wc-arrived">
        <circle className="wc-check" cx={GOAL.x + 78} cy={GOAL.y - 74} r="30" />
        <path className="wc-check-mark" d={`m${GOAL.x + 65} ${GOAL.y - 74} 9 10 17-19`} />
      </g>
    </svg>
  )
}
