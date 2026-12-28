// AI에게 묻는 움직이는 그림. 질문마다 상 차리기, 동네에서 찾기, 인증 보기로 다르게 답한다. 핸드폰과 PC가 함께 쓰고, 놓는 자리와 크기는 각 화면 CSS가 정한다
import Icon from '@/shared/ui/Icon'
import { DISH_SRC } from '@/shared/utils/dish'
import CertBadge from '@/shared/ui/CertBadge'
import { menuName, placeName, tr } from '@/core/i18n'
import map from '../assets/map.svg'
import table from '../assets/table.svg'
import './AiStage.css'

const RING = ['soup', 'fish', 'rice', 'noodle', 'porridge', 'meat', 'salad', 'sushi']
const SEATS = [-90, 30, 150] // 상 위의 세 자리(도)
const STEP = 360 / RING.length

/** 둘레를 돌던 음식이 제자리로 갈 때 가까운 쪽으로 이어서 돌게 각도를 맞춘다 */
const onward = (from, to) => from + ((((to - from) % 360) + 360) % 360)

function place(kind, i, phase, picks) {
  const start = i * STEP - 90
  const turned = start + 220
  const at = (angle, far, scale) => ({ transform: `rotate(${angle}deg) translateX(${far}cqw) rotate(${-angle}deg)`, '--size': scale })
  if (phase === 'search') return at(turned, 39, 0.5)
  const seat = picks.findIndex(([picked]) => picked === kind)
  if (phase === 'done') return seat < 0 ? at(turned, 39, 0) : at(onward(turned, SEATS[seat]), 25, 1)
  return at(start, 39, 0)
}

const Plate = ({ kind }) => <img src={DISH_SRC[kind]} alt="" draggable="false" />

/** 음식이 상을 돌다가 고른 셋만 내려앉는다 */
function TableScene({ phase, example }) {
  return (
    <div className="ai-table">
      <img className="ai-table-top" src={table} alt="" width="400" height="400" draggable="false" />
      {RING.map((kind, i) => (
        <span key={kind} className="ai-dish" style={place(kind, i, phase, example.picks)}><Plate kind={kind} /></span>
      ))}
      {phase === 'done' && example.picks.map(([kind, menu], i) => <p key={kind} className={`ai-name ai-name--${i + 1}`}>{menuName(menu)}</p>)}
    </div>
  )
}

/** 질문에 적은 동네로 지도가 다가가고 세 곳이 꽂힌다 */
function MapScene({ phase, example }) {
  return (
    <div className="ai-table ai-map">
      <img className="ai-map-land" src={map} alt="" draggable="false" />
      {phase !== 'idle' && phase !== 'type' && <p className="ai-area"><Icon name="map-pin" size={18} />{placeName(example.area)}</p>}
      {phase === 'done' && example.picks.map(([kind, menu], i) => (
        <div key={kind} className={`ai-pin ai-pin--${i + 1}`}><span><Plate kind={kind} /></span><p>{menuName(menu)}</p></div>
      ))}
    </div>
  )
}

/** 인증을 하나씩 확인하고, 인증을 받은 곳만 남긴다 */
const OTHERS = [['jajang', '짬뽕'], ['meat', '갈비탕']]
function CertScene({ phase, example }) {
  const [a, b, c] = example.picks
  const rows = [OTHERS[0], a, b, OTHERS[1], c]
  let seat = 0
  return (
    <ul className="ai-table ai-certs">
      {rows.map((row, i) => {
        const picked = example.picks.includes(row)
        const y = phase === 'done' && picked ? 8 + 29 * seat++ : 1 + 20 * i
        return (
          <li key={row[1]} className={picked ? 'is-picked' : ''} style={{ transform: `translateY(${y}cqw)`, '--turn': i }}>
            <Plate kind={row[0]} />
            <div><strong>{menuName(row[1])}</strong>{picked && (phase === 'search' || phase === 'done') && <CertBadge cert={example.cert} />}</div>
          </li>
        )
      })}
    </ul>
  )
}

const SCENES = { table: TableScene, map: MapScene, certs: CertScene }

export default function AiStage({ demo }) {
  const { phase, typed, example, stage } = demo
  const sent = phase === 'search' || phase === 'done'
  const done = phase === 'done'
  const Scene = SCENES[example.scene]
  return (
    <div className={`ai-stage ai-stage--${phase}`} ref={stage}>
      <div className="ai-talk">
        {sent && <p className="ai-bubble ai-bubble--me">{example.question}</p>}
        {phase === 'search' && <p className="ai-bubble">{tr('조건에 맞는 식당을 찾고 있어요')}</p>}
        {done && <p className="ai-bubble">{example.answer}</p>}
      </div>
      <Scene key={example.scene} phase={phase} example={example} />
      <div className="ai-input" aria-hidden="true">
        <span className={phase === 'type' && typed ? 'ai-typing' : ''}>
          {phase === 'type' && typed ? [...example.question].slice(0, typed).join('') : tr('AI에게 질문해 식당을 추천받아 보세요')}
        </span>
        <i><Icon name="arrow-up" size={20} strokeWidth={2.6} /></i>
      </div>
    </div>
  )
}

/** 다른 질문을 눌러 다시 본다. 아래 한 줄은 그 질문에서 볼 수 있는 특징 */
export function AiExamples({ demo }) {
  return (
    <>
      <div className="ai-examples" role="group" aria-label={tr('질문 예시')}>
        {demo.examples.map(({ label }, i) => (
          <button key={label} type="button" className={`chip ${i === demo.index ? 'on' : ''}`} aria-pressed={i === demo.index} onClick={() => demo.play(i)}>{label}</button>
        ))}
      </div>
      <p className="ai-point"><Icon name="check" size={20} strokeWidth={2.4} />{demo.example.point}</p>
    </>
  )
}
