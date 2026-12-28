// 휴대폰의 밥도장 그림. 떡살처럼 테두리와 가운데 무늬를 새겨 인주 한 가지 색으로 찍은 모양이다 (장식용)
// 색은 seal.css가 정한다: 찍힌 곳은 currentColor, 파낸 곳은 --seal-paper
import { GUIDE, PLACES, REGULAR } from '../../lib/stamps'
import './seal.css'

const C = 50
const point = (r, a) => `${(C + r * Math.cos(a)).toFixed(1)} ${(C + r * Math.sin(a)).toFixed(1)}`
const around = (n, draw) => Array.from({ length: n }, (_, i) => draw((i / n) * 2 * Math.PI - Math.PI / 2, i))

/** 꽃잎이 n장인 둘레. n이 0이면 원 */
const flower = (r, n, depth) => {
  const steps = 180
  return `M${around(steps, (a) => point(r - depth + depth * Math.abs(Math.cos((n * (a + Math.PI / 2)) / 2)), a)).join('L')}Z`
}
/** 모서리가 둥근 네모 둘레 (낙관) */
const square = (r) => `M${around(180, (a) => {
  const k = (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** (-1 / 5)
  return point(r * k, a)
}).join('L')}Z`

const dots = (n, r, size) => around(n, (a, i) => { const [x, y] = point(r, a).split(' '); return <circle key={i} className="seal-cut" cx={x} cy={y} r={size} /> })
const petals = (n, r) => around(n, (a, i) => {
  const [x, y] = point(r, a).split(' ')
  return <ellipse key={i} className="seal-cut" cx={x} cy={y} rx="4.2" ry="1.9" transform={`rotate(${(a * 180) / Math.PI} ${x} ${y})`} />
})
const ring = (r, width = 1.6) => <circle className="seal-line" cx={C} cy={C} r={r} strokeWidth={width} />
const waves = (n, r) => <path className="seal-line" strokeWidth="2" d={`M${around(n * 12, (a) => point(r + 1.9 * Math.sin(n * a), a)).join('L')}Z`} />

const bowl = (
  <>
    <path className="seal-cut" d="M33 49c1-10 8-15 17-15s16 5 17 15z" />
    <path className="seal-cut" d="M28 52h44c0 11-6 18-14 20v3H42v-3c-8-2-14-9-14-20z" />
    <path className="seal-line" d="M43 29c-2-2-2-4 0-6M50 28c-2-2-2-5 0-7M57 29c-2-2-2-4 0-6" strokeWidth="2.2" />
    <path className="seal-ink" d="M35 59c8 4 22 4 30 0" />
  </>
)
/** 단골 도장의 무늬: 단계만큼 숟가락을 부채처럼 편다 */
const SPREAD = { 1: [0], 2: [-15, 15], 3: [-27, 0, 27] }
const spoons = (count) => SPREAD[count].map((turn) => (
  <g key={turn} transform={`rotate(${turn} 50 78)`}>
    <ellipse className="seal-cut" cx="50" cy="32" rx="8" ry="11" />
    <path className="seal-line" d="M50 41v33" strokeWidth="4.4" />
  </g>
))
/** 다른 도장은 무늬 아래에 단계만큼 작은 숟가락을 놓는다 */
const smallSpoons = (count) => Array.from({ length: count }, (_, i) => {
  const x = 50 + (i - (count - 1) / 2) * 12
  return (
    <g key={i}>
      <ellipse className="seal-cut" cx={x} cy="69" rx="4.5" ry="5.8" />
      <path className="seal-line" d={`M${x} 73v11`} strokeWidth="3" />
    </g>
  )
})
const house = (
  <>
    <path className="seal-cut" d="M24 45c9-2 15-8 18-16h16c3 8 9 14 18 16l-2 5H26z" />
    <path className="seal-ink" d="M44 33l-7 14M50 32v15M56 33l7 14" />
    <path className="seal-cut" fillRule="evenodd" d="M31 53h38v17H31zM45 70V58h10v12zM35 57v7h6v-7zM59 57v7h6v-7z" />
  </>
)
const road = (
  <>
    <path className="seal-cut" fillRule="evenodd" d="M50 23c-8 0-13.5 6-13.5 13 0 9 9 15 13.5 21 4.5-6 13.5-12 13.5-21 0-7-5.5-13-13.5-13zm0 8a5 5 0 1 1 0 10 5 5 0 0 1 0-10z" />
    <path className="seal-line" d="M37 57c-8 2-12 5-9 9 5 6 39 6 44 0 3-4-1-7-9-9" strokeWidth="3" />
  </>
)
const lens = (
  <>
    <circle className="seal-line" cx="46" cy="46" r="15.5" strokeWidth="4.5" />
    <path className="seal-line" d="M58 58l13 13" strokeWidth="6.5" />
    <path className="seal-line" d="M39 46l5 5.5 9-10" strokeWidth="4" />
  </>
)
const sign = (
  <>
    <path className="seal-line" d="M50 25v45" strokeWidth="4" />
    <path className="seal-cut" d="M33 29h29l7 6.5-7 6.5H33zM67 46H38l-7 6.5 7 6.5h29z" />
  </>
)

/** 받은 단계는 1, 2, 3. 오를수록 꽃잎과 숟가락이 늘어난다. 아직 못 받았으면 첫 단계의 모양이다 */
const STEPS = { regular: REGULAR, places: PLACES, guide: GUIDE }
const stageOf = (name, level) => Math.max(0, STEPS[name]?.indexOf(level) ?? 0) + 1

const SEALS = {
  first: () => ({ edge: flower(47, 0, 0), rim: <>{ring(42.5)}{dots(28, 37.5, 1.3)}</>, motif: bowl }),
  regular: (stage) => {
    const n = [8, 12, 16][stage - 1]
    return { edge: flower(48, n, 5), rim: petals(n * 2, 40), motif: spoons(stage) }
  },
  places: (stage) => {
    const n = [8, 12, 16][stage - 1]
    return { edge: flower(48, n, 4), rim: <path className="seal-line" d={flower(41.5, n, 3.5)} strokeWidth="2" />, motif: house }
  },
  round: () => ({ edge: flower(47, 0, 0), rim: <>{waves(16, 41)}{ring(36.5, 1.4)}</>, motif: road }),
  keeper: () => ({ edge: square(43), rim: <path className="seal-line" d={square(37.5)} strokeWidth="2" />, motif: lens }),
  guide: (stage) => {
    const n = [4, 8, 12][stage - 1]
    return { edge: flower(48, n, n === 4 ? 8 : 5), rim: <>{ring(40, 1.6)}</>, motif: sign }
  },
}

/** 도장마다 늘 같은 자리에 인주가 덜 묻은 티를 낸다 */
const specks = (name) => {
  let seed = [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7)
  const next = () => (seed = (seed * 137 + 29) % 9973) / 9973
  return Array.from({ length: 12 }, (_, i) => {
    const [x, y] = point(20 + next() * 28, next() * 2 * Math.PI).split(' ')
    return <ellipse key={i} cx={x} cy={y} rx={(0.4 + next() * 0.9).toFixed(2)} ry={(0.3 + next() * 0.6).toFixed(2)} />
  })
}

/** name: 도장의 key(first, regular, places, round, keeper) 또는 'guide'. level: 받은 단계. on: 받았는지 */
export default function Seal({ name, level, on = true, seed = name, className = '' }) {
  const stage = stageOf(name, level)
  const { edge, rim, motif } = SEALS[name](stage)
  const small = level > 0 && name !== 'regular'
  return (
    <svg className={`seal ${on ? 'on' : ''} ${className}`} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <path className="seal-body" d={edge} />
      {rim}
      <g transform={small ? 'translate(10 -3) scale(.8)' : 'translate(1 1.5) scale(.98)'}>{motif}</g>
      {small && smallSpoons(stage)}
      {on && <g className="seal-specks">{specks(seed)}</g>}
    </svg>
  )
}
