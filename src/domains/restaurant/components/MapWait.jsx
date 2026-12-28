// 지도가 그려지기 전의 자리: 길이 그어지고 핀이 놓인다. 핸드폰과 PC의 위치는 Home.mobile.css, Home.desktop.css에 따로 둔다
import { WaitNote } from '@/shared/ui/loading/Loading'
import { tr } from '@/core/i18n'
import './mapWait.css'

const PIN = 'M0 0c-7-9-11-14-11-20a11 11 0 0 1 22 0c0 6-4 11-11 20z'
const PINS = [[52, 74], [120, 48], [188, 88]]

/** done: 지도가 준비되면 옅어지며 사라진다 */
export default function MapWait({ done }) {
  return (
    <div className={done ? 'map-wait done' : 'map-wait'}>
      {!done && (
        <div className="map-wait-in">
          <svg viewBox="0 0 240 120" width="240" height="120" aria-hidden="true">
            <path className="map-wait-road" d="M10 98C40 98 40 74 70 74S96 48 120 48s28 40 68 40 30-34 44-34" pathLength="1" />
            {PINS.map(([x, y], i) => (
              <g key={x} transform={`translate(${x} ${y})`}><g className="map-wait-pin" style={{ '--i': i }}><path d={PIN} /><circle cy="-20" r="4" /></g></g>
            ))}
          </svg>
          <p aria-hidden="true">{tr('지도를 펼치고 있어요')}</p>
          <WaitNote />
        </div>
      )}
    </div>
  )
}
