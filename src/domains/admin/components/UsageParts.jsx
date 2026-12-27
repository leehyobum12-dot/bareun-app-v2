// 통계 화면(전체 성과, 이용 분석)이 함께 쓰는 조각
import { Link } from 'react-router-dom'
import Icon from '@/shared/ui/Icon'
import { count } from '../lib/usageFormat'

export const RANGES = [[1, '오늘', '어제 이 시각까지'], [7, '7일', '이전 7일'], [30, '30일', '이전 30일'], [90, '90일', '이전 90일']]
export const prevLabelOf = (days) => RANGES.find(([value]) => value === days)[2]

export const RangePicker = ({ days, onChange }) => (
  <div className="usage-seg" role="group" aria-label="기간">
    {RANGES.map(([value, name]) => (
      <button key={value} aria-pressed={days === value} onClick={() => onChange(value)}>{name}</button>
    ))}
  </div>
)

/** 이전 기간과 견준 변화. 이전 기록이 없으면 견줄 수 없으므로 적지 않는다 */
export function Change({ now, prev, prevLabel, lowerIsBetter, points }) {
  if (prev == null) return null
  const diff = points ? now - prev : Math.round(((now - prev) / prev) * 100)
  const tone = diff === 0 ? '' : (diff > 0) === !lowerIsBetter ? 'good' : 'bad'
  return (
    <p className={`usage-change ${tone}`}>
      {diff === 0 ? '변화 없음' : `${diff > 0 ? '▲' : '▼'} ${count(Math.abs(diff))}${points ? '%p' : '%'}`}
      <span>{prevLabel}보다</span>
    </p>
  )
}

export const Card = ({ title, sub, wide, action, className = '', children }) => (
  <section className={`usage-card ${wide ? 'usage-wide' : ''} ${className}`}>
    <div className="usage-card-head"><h2>{title}</h2>{action}</div>
    {sub && <p className="usage-sub">{sub}</p>}
    {children}
  </section>
)

// state를 주는 곳은 주소가 같아도 방문 기록을 새로 쌓는다
export const More = ({ to, state, children }) => <Link className="usage-more" to={to} state={state} replace={state ? false : undefined}>{children}<Icon name="chevron-right" size={16} /></Link>

/** 화면 맨 위의 큰 숫자. text를 주면 숫자 대신 그 글자를 보여 준다. 이전 값이 0이면 비율을 낼 수 없어 비교를 뺀다 */
export function Score({ icon, label, value, unit, text, main, note, prev, points, prevLabel }) {
  return (
    <div className={`usage-tile usage-score ${main ? 'main' : ''}`}>
      <Icon name={icon} size={22} />
      <h2>{label}</h2>
      <strong>{text ?? `${count(value)}${unit}`}</strong>
      <Change now={value} prev={points || prev > 0 ? prev : null} points={points} prevLabel={prevLabel} />
      {note && <small>{note}</small>}
    </div>
  )
}

/** 단계마다 얼마나 남는지. rows: [이름, 값, 단위][] */
export function Steps({ rows }) {
  const most = Math.max(1, ...rows.map(([, value]) => value))
  return (
    <ol className="usage-rank">
      {rows.map(([name, value, unit]) => (
        <li key={name}>
          <div><span>{name}</span><strong>{count(value)}{unit}</strong></div>
          {value > 0 && <i style={{ width: `${Math.max(1, (value / most) * 100)}%` }} aria-hidden="true" />}
        </li>
      ))}
    </ol>
  )
}

/** 이름과 값을 짝지은 목록. rows: [이름, 값, 설명?][] */
export const Facts = ({ rows }) => (
  <dl className="usage-facts">
    {rows.map(([name, value, note]) => (
      <div key={name}><dt>{name}{note && <small>{note}</small>}</dt><dd>{value}</dd></div>
    ))}
  </dl>
)

/** 그래프의 값을 그대로 읽는 표 */
export const DataTable = ({ heads, rows }) => (
  <details className="usage-table">
    <summary>표로 보기</summary>
    <div>
      <table>
        <thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map(([name, ...cells]) => (
            <tr key={name}><th scope="row">{name}</th>{cells.map((c, i) => <td key={heads[i + 1]}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  </details>
)
