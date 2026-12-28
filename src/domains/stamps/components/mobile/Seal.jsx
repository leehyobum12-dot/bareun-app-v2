// 휴대폰의 밥도장 그림 (장식용). 도장마다 색, 테두리 모양, 장면이 다르다
// 음식 그림(shared/assets/dishes)처럼 그림 안의 색은 이 파일이 정한다. 화면의 색으로 쓰지 않는다
import { useId } from 'react'
import { GUIDE, PLACES, REGULAR } from '../../lib/stamps'
import './seal.css'

const C = 60
const TAU = 2 * Math.PI
const GOLD = '#E9B949'
const BRASS = '#F4CB6C'
const BRASS_DARK = '#B9812A'
const CREAM = '#FFF8EA'
const WOOD = '#8A5530'
const WOOD_DARK = '#643A1E'

/* ── 테두리 모양: 각도마다 중심에서의 거리(1이 가장 바깥) ── */
const SHAPES = {
  circle: () => 1,
  flower: (a, n) => 0.9 + 0.1 * Math.abs(Math.cos((n * (a + Math.PI / 2)) / 2)),
  square: (a) => 0.9 * (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** (-1 / 5),
  wave: (a, n) => 0.965 + 0.035 * Math.cos(n * a),
  hexagon: (a) => {
    const side = TAU / 6
    const turn = (((a + Math.PI / 2) % side) + side) % side
    return 0.45 + (0.55 * Math.cos(side / 2)) / Math.cos(turn - side / 2)
  },
}
const at = (r, a) => [C + r * Math.cos(a), C + r * Math.sin(a)]
const outline = ([shape, n], r) => `M${Array.from({ length: 240 }, (_, i) => {
  const a = (i / 240) * TAU
  return at(r * SHAPES[shape](a, n), a).map((v) => v.toFixed(1)).join(' ')
}).join('L')}Z`
/** 테두리를 따라 놓는 구슬 */
const beads = ([shape, n], count, r, size, fill) => Array.from({ length: count }, (_, i) => {
  const a = (i / count) * TAU - Math.PI / 2
  const [x, y] = at(r * SHAPES[shape](a, n), a)
  return <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={size} fill={fill} />
})

/* ── 장면: 창 안에 그리는 그림. stage는 1, 2, 3 ── */
const line = (d, stroke, strokeWidth, more) => <path d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...more} />

const Meal = () => (
  <>
    <path d="M0 82h120v40H0z" fill="#C97B45" />
    <path d="M0 82h120v3H0z" fill="#E09A62" />
    <ellipse cx="60" cy="88" rx="25" ry="4.5" fill="#8F4F26" opacity=".55" />
    <path d="M38 56c0-14 9-21 22-21s22 7 22 21z" fill="#FFFDF6" />
    <path d="M64 35.3C75 36.5 82 43.5 82 56H70c1-9-1-16-6-20.7z" fill="#EFE4CC" />
    <path d="M48 47l3-2M56 42l3 1M52 52l3-1M63 48l3-2M60 53h3M70 51l2-2" stroke="#E3D3B1" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="60" cy="38" r="3.6" fill="#B8322A" />
    <circle cx="58.9" cy="36.9" r="1.1" fill="#F08A78" />
    <path d="M32 55h56c0 15-8 24-17 27v5H49v-5c-9-3-17-12-17-27z" fill="#F7F3EA" />
    <path d="M76 55h12c0 15-8 24-17 27v5H61v-4c9-4 15-13 15-28z" fill="#D9D4C8" />
    <path d="M33.5 64c14 4 39 4 53 0l-1.3 5c-13 3.5-37.4 3.5-50.4 0z" fill="#2F5D8C" />
    {line('M32 55h56', '#FFFFFF', 2.4)}
    {line('M49 30c-3-3-3-6 0-9M60 27c-3-3-3-7 0-10M71 30c-3-3-3-6 0-9', '#FFFFFF', 2.6, { opacity: 0.9 })}
  </>
)

const SPREAD = { 1: [0], 2: [-17, 17], 3: [-30, 0, 30] }
/** 단골: 단계만큼 놋숟가락을 펴고 붉은 매듭으로 묶는다 */
const Spoons = ({ stage }) => (
  <>
    <path d="M-10 50L50-10M10 70L70 10M-10 90L90-10M10 110l100-100M30 130L130 30M50 130l80-80M-10 70l80 80M-10 30L110 150M10 10l120 120M30-10l100 100M70-10l60 60" stroke="#5876A8" strokeWidth="1" opacity=".55" />
    <g transform={stage === 3 ? 'translate(6 8) scale(.9)' : undefined}>
      {SPREAD[stage].map((turn) => (
        <g key={turn} transform={`rotate(${turn} 60 84)`}>
          {line('M60 48v47', BRASS_DARK, 5.6)}
          {line('M59.3 48v46', BRASS, 3.6)}
          <ellipse cx="60" cy="37" rx="9.6" ry="13" fill={BRASS_DARK} />
          <ellipse cx="59.4" cy="36.4" rx="8.4" ry="11.8" fill={BRASS} />
          <ellipse cx="60" cy="37.5" rx="5.6" ry="8.6" fill="#DDA540" />
          {line('M55.5 33c.6-2.4 1.8-4 3.5-4.8', '#FFF3CF', 1.8)}
        </g>
      ))}
      <path d="M57 86l-6 13 5-1.5 3 3.5 1-12zM63 86l6 13-5-1.5-3 3.5-1-12z" fill="#A92B2B" />
      <path d="M60 83c-5-6-13-5-12 0s8 5 12 1c4 4 11 4 12-1s-7-6-12 0z" fill="#D8463C" />
      <circle cx="60" cy="83.5" r="3.6" fill="#F0685A" />
    </g>
  </>
)

/** 밥집: 단계가 오르면 등불이 켜지고, 이층집이 된다 */
const Hanok = ({ stage }) => (
  <>
    <circle cx="83" cy="36" r="9" fill={stage === 3 ? '#FFF6D6' : '#F28C5B'} />
    <path d="M0 74c14-16 26-20 40-10 12-14 30-15 44 0 12-8 24-4 36 8v50H0z" fill={stage === 3 ? '#2C5A55' : '#9CBF9A'} />
    <path d="M0 87h120v35H0z" fill={stage === 3 ? '#24453A' : '#6E9C74'} />
    <path d="M52 88h16l7 34H45z" fill="#EAD9B0" />
    {stage === 3 && (
      <>
        <path d="M45 40h30v14H45z" fill="#C9743F" />
        <path d="M49 43h9v9h-9zM62 43h9v9h-9z" fill="#FFE08A" />
        <path d="M36 43c7-1.5 11-5 14-11h20c3 6 7 9.5 14 11l-2 3.5H38z" fill="#33424A" />
        {line('M50 32h20', '#6B7F88', 2.6)}
      </>
    )}
    <path d="M36 62h48v26H36z" fill="#F6E7C6" />
    <path d="M36 62h48v5H36z" fill="#000" opacity=".16" />
    <path d="M35 62h4v27h-4zM81 62h4v27h-4zM51.5 62h3v26h-3zM65.5 62h3v26h-3z" fill={WOOD} />
    <path d="M41 69h9v11h-9zM70 69h9v11h-9z" fill="#FFD978" />
    <path d="M45.5 69v11M41 74.5h9M74.5 69v11M70 74.5h9" stroke={WOOD} strokeWidth="1.3" />
    <path d="M54.5 68h11v20h-11z" fill={WOOD_DARK} />
    <path d="M56 69.5h8v8h-8z" fill="#FFE9AE" />
    <path d="M23 61c10-2 16-7 20-15h34c4 8 10 13 20 15l-3 5H26z" fill="#3E5058" />
    <path d="M23 61c10-2 16-7 20-15h6c-3 9-9 15-19 18h-5.5z" fill="#5A7079" />
    <path d="M50 47l-6 18M57 47l-2 18M63 47l2 18M70 47l6 18" stroke="#2A383F" strokeWidth="1.6" />
    {line('M43 46h34', '#7F959E', 3.2)}
    {line('M25 65.5h70', '#C95B34', 2)}
    {stage > 1 && [31, 89].map((x) => (
      <g key={x}>
        <path d={`M${x} 66v4`} stroke={WOOD_DARK} strokeWidth="1.2" />
        <ellipse cx={x} cy="75" rx="4.6" ry="5.6" fill="#E5483A" />
        <ellipse cx={x} cy="75" rx="1.8" ry="5.6" fill="#FFB36B" />
        <path d={`M${x - 2.5} 69.5h5M${x - 2.5} 80.5h5`} stroke={BRASS} strokeWidth="1.6" />
      </g>
    ))}
  </>
)

const Village = () => (
  <>
    <circle cx="36" cy="37" r="8" fill="#FFD36B" />
    <path d="M70 34c1-5 8-6 10-2 4-2 8 1 7 5H66c-1-2 1-4 4-3z" fill="#FFFFFF" />
    <path d="M0 66c16-16 30-18 44-6 14-16 34-16 50-2 10-4 18 0 26 6v60H0z" fill="#7FC6A0" />
    <path d="M0 80c20-12 40-10 58-2 20-10 42-8 62 2v44H0z" fill="#4FA27D" />
    <path d="M52 122c-4-13 24-15 22-25s-34-7-34-15 18-8 26-9" fill="none" stroke="#FFF1CF" strokeWidth="7" strokeLinecap="round" />
    <path d="M52 122c-4-13 24-15 22-25s-34-7-34-15 18-8 26-9" fill="none" stroke="#E2C78E" strokeWidth="1.4" strokeDasharray="3 4" strokeLinecap="round" />
    <path d="M24 78l7-6 7 6v9H24z" fill="#FFF8EA" />
    <path d="M22 79l9-8 9 8" fill="none" stroke="#D8643C" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M84 90l6-5 6 5v8H84z" fill="#FFF8EA" />
    <path d="M82 91l8-7 8 7" fill="none" stroke="#2F6F9C" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    <ellipse cx="66" cy="73.5" rx="7" ry="2.4" fill="#2C6B51" opacity=".5" />
    <path d="M66 73c-9-11-14-17-14-25a14 14 0 0 1 28 0c0 8-5 14-14 25z" fill="#D9432F" />
    <path d="M66 73c9-11 14-17 14-25a14 14 0 0 0-11-13.7c6 9 4 24-3 38.7z" fill="#AE2C22" />
    <circle cx="66" cy="48" r="6" fill={CREAM} />
  </>
)

const Lens = () => (
  <>
    <path d="M0 0h120v120H0z" fill="#F9DDE6" />
    <path d="M31 27h42a4 4 0 0 1 4 4v58a4 4 0 0 1-4 4H31a4 4 0 0 1-4-4V31a4 4 0 0 1 4-4z" fill="#E3B4C6" transform="rotate(-6 52 60) translate(2 3)" />
    <g transform="rotate(-6 52 60)">
      <path d="M31 27h42a4 4 0 0 1 4 4v58a4 4 0 0 1-4 4H31a4 4 0 0 1-4-4V31a4 4 0 0 1 4-4z" fill="#FFFDF8" />
      <path d="M36 36h20" stroke="#8C3B66" strokeWidth="4" strokeLinecap="round" />
      <path d="M36 47h31M36 56h31M36 65h31M36 74h18" stroke="#E5CBD6" strokeWidth="3" strokeLinecap="round" />
    </g>
    {line('M82 82l15 15', WOOD_DARK, 10)}
    {line('M81.5 81.5l14 14', '#B5743F', 6)}
    <circle cx="68" cy="67" r="20" fill={BRASS_DARK} />
    <circle cx="67.4" cy="66.4" r="19" fill={BRASS} />
    <circle cx="68" cy="67" r="14.8" fill="#D6F0F2" />
    <path d="M56 61c2-5 6-8 11-8.5" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
    {line('M61 67.5l5 5.5 9.5-11', '#2B8A57', 4.6)}
  </>
)

/** 길잡이: 단계가 오르면 표지판이 하나 늘고, 눈 덮인 산이 보인다 */
const Signpost = ({ stage }) => (
  <>
    {stage === 3 && (
      <>
        <path d="M8 84l28-46 28 46zM52 84l28-52 34 52z" fill="#8FA6C4" />
        <path d="M36 38l28 46H44zM80 32l34 52H92z" fill="#6F87A8" />
        <path d="M36 38l9 15-5-1-4 4-4-4-5 1zM80 32l10 15-6-1-4 5-4-5-5 1z" fill="#FFFFFF" />
      </>
    )}
    <path d="M0 78c16-18 32-20 48-8 16-18 40-14 72 6v46H0z" fill="#F0C063" />
    <path d="M0 90c24-12 50-12 70-3 18-6 34-4 50 3v32H0z" fill="#9DAA55" />
    <ellipse cx="60" cy="95" rx="13" ry="3" fill="#66702F" opacity=".5" />
    <path d="M56.5 28h7v67h-7z" fill={WOOD} />
    <path d="M61 28h2.5v67H61z" fill={WOOD_DARK} />
    <path d="M53 27.5l7-6 7 6z" fill="#D8643C" />
    <path d="M40 34h37l9 8-9 8H40a2 2 0 0 1-2-2V36a2 2 0 0 1 2-2z" fill="#2F7D74" />
    <path d="M38 46.5h41.5L77 50H40a2 2 0 0 1-2-2z" fill="#1E5A54" />
    <path d="M80 54H45l-9 8 9 8h35a2 2 0 0 0 2-2V56a2 2 0 0 0-2-2z" fill="#D8643C" />
    <path d="M82 66.5H41.5L45 70h35a2 2 0 0 0 2-2z" fill="#A8431F" />
    <path d="M46 41h22M54 61.5h20" stroke={CREAM} strokeWidth="3.2" strokeLinecap="round" />
    {stage > 1 && (
      <>
        <path d="M44 73h27l6 5.5-6 5.5H44a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z" fill="#E9B949" />
        <path d="M42 81h32l-3 3H44a2 2 0 0 1-2-2z" fill="#B9812A" />
      </>
    )}
    <path d="M36 95c-1-7 1-11 4-14 3 4 4 8 3 14zM80 96c-1-5 1-9 3-11 3 3 4 7 3 11z" fill="#5E7B3A" />
  </>
)

/** 단계가 있는 도장은 받은 단계의 순서(1, 2, 3)로 그린다. 아직 못 받았으면 첫 단계의 모양이다 */
const STEPS = { regular: REGULAR, places: PLACES, guide: GUIDE }
const stageOf = (name, level) => Math.max(0, STEPS[name]?.indexOf(level) ?? 0) + 1

/** shape: 테두리, deep·main: 테두리의 그늘과 밝은 쪽, pale: 테두리 장식, sky: 장면의 바탕 위아래 */
const SEALS = {
  first: { shape: () => ['circle'], deep: '#A8380F', main: '#EC6A34', pale: '#FFE0BF', sky: ['#FFE9C4', '#FFD08A'], Scene: Meal },
  regular: { shape: (stage) => ['flower', [8, 12, 16][stage - 1]], deep: '#16284E', main: '#36568F', pale: '#B9CBEA', sky: ['#41639F', '#213A6C'], Scene: Spoons },
  places: { shape: () => ['square'], deep: '#143A30', main: '#2F7560', pale: '#CDE7D3', sky: ['#FFE8B8', '#FBC88B'], night: ['#1F3A5F', '#3F6C86'], Scene: Hanok },
  round: { shape: () => ['wave', 14], deep: '#0B4B58', main: '#2B97A3', pale: '#CFF0EE', sky: ['#A9DFEA', '#E3F6EE'], Scene: Village },
  keeper: { shape: () => ['hexagon'], deep: '#561F41', main: '#A04A78', pale: '#F8D3E0', sky: ['#F9DDE6', '#F3C5D4'], Scene: Lens },
  guide: { shape: (stage) => ['flower', [4, 6, 8][stage - 1]], deep: '#33285F', main: '#7363B5', pale: '#DDD6F7', sky: ['#E9F1FB', '#FFF0C9'], Scene: Signpost },
}

/** 단계만큼의 숟가락. 단골은 장면이 숟가락이라 따로 달지 않는다 */
function StageTag({ stage, deep }) {
  const half = 7 + stage * 5.5
  return (
    <>
      <rect x={60 - half} y="94" width={half * 2} height="24" rx="12" fill={deep} />
      <rect x={60 - half + 2} y="96" width={half * 2 - 4} height="20" rx="10" fill={CREAM} />
      {Array.from({ length: stage }, (_, i) => {
        const x = 60 + (i - (stage - 1) / 2) * 11
        return (
          <g key={i}>
            <path d={`M${x} 104v9`} stroke={BRASS_DARK} strokeWidth="2.8" strokeLinecap="round" />
            <ellipse cx={x} cy="102.5" rx="3.7" ry="4.7" fill={BRASS_DARK} />
            <ellipse cx={x - 0.4} cy="102" rx="2.3" ry="3.2" fill={GOLD} />
          </g>
        )
      })}
    </>
  )
}

/** name: 도장의 key(first, regular, places, round, keeper) 또는 'guide'. level: 받은 단계. on: 받았는지 */
export default function Seal({ name, level, on = true, className = '' }) {
  const id = useId()
  const { shape, deep, main, pale, sky, night, Scene } = SEALS[name]
  const stage = stageOf(name, level)
  const edge = shape(stage)
  const [top, bottom] = stage === 3 && night ? night : sky
  const top3 = stage === 3 // 가장 높은 단계는 금테를 두른다
  const url = (part) => `url(#${id}${part})`
  return (
    <svg className={`seal ${on ? 'on' : ''} ${className}`} viewBox="0 0 120 122" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={main} />
          <stop offset="1" stopColor={deep} />
        </linearGradient>
        <linearGradient id={`${id}gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE9A8" />
          <stop offset=".45" stopColor={GOLD} />
          <stop offset="1" stopColor="#A86E18" />
        </linearGradient>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
        <clipPath id={`${id}window`}><path d={outline(edge, 43)} /></clipPath>
      </defs>
      <path d={outline(edge, 57)} fill={deep} opacity=".22" transform="translate(0 3.5)" />
      <path d={outline(edge, 57)} fill={top3 ? url('gold') : deep} />
      <path d={outline(edge, top3 ? 53.5 : 55.5)} fill={url('rim')} />
      {stage === 1 && <path d={outline(edge, 49.5)} fill="none" stroke={pale} strokeWidth="1.4" strokeDasharray="3.5 3" strokeLinecap="round" opacity=".85" />}
      {stage > 1 && beads(edge, 36, top3 ? 48.7 : 49.7, 1.5, top3 ? GOLD : pale)}
      <path d={outline(edge, 45)} fill={top3 ? url('gold') : pale} />
      <g clipPath={url('window')}>
        <path d="M0 0h120v122H0z" fill={url('sky')} />
        <Scene stage={stage} />
        {/* 창 위쪽의 그늘과 왼쪽 위의 빛으로 깊이를 준다 */}
        <path d={outline(edge, 44)} fill="none" stroke={deep} strokeWidth="5" opacity=".2" transform="translate(0 2)" />
      </g>
      {level > 0 && name !== 'regular' && <StageTag stage={stage} deep={top3 ? '#A86E18' : deep} />}
    </svg>
  )
}
