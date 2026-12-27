// AI에게 물으면 상이 차려지는 움직이는 그림. 핸드폰과 PC가 함께 쓰고, 놓는 자리와 크기는 각 화면 CSS가 정한다
import Icon from '@/shared/ui/Icon'
import { DISH_SRC } from '@/shared/utils/dish'
import { menuName, tr } from '@/core/i18n'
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

export default function AiStage({ demo }) {
  const { phase, typed, example, stage } = demo
  const sent = phase === 'search' || phase === 'done'
  const done = phase === 'done'
  return (
    <div className={`ai-stage ai-stage--${phase}`} ref={stage}>
      <div className="ai-talk">
        {sent && <p className="ai-bubble ai-bubble--me">{example.question}</p>}
        {phase === 'search' && <p className="ai-bubble">{tr('조건에 맞는 식당을 찾고 있어요')}</p>}
        {done && <p className="ai-bubble">{example.answer}</p>}
      </div>
      <div className="ai-table">
        <img className="ai-table-top" src={table} alt="" width="400" height="400" draggable="false" />
        {RING.map((kind, i) => (
          <span key={kind} className="ai-dish" style={place(kind, i, phase, example.picks)}><img src={DISH_SRC[kind]} alt="" draggable="false" /></span>
        ))}
        {done && example.picks.map(([kind, menu], i) => <p key={kind} className={`ai-name ai-name--${i + 1}`}>{menuName(menu)}</p>)}
      </div>
      <div className="ai-input" aria-hidden="true">
        <span className={phase === 'type' && typed ? 'ai-typing' : ''}>
          {phase === 'type' && typed ? [...example.question].slice(0, typed).join('') : tr('AI에게 질문해 식당을 추천받아 보세요')}
        </span>
        <i><Icon name="arrow-up" size={20} strokeWidth={2.6} /></i>
      </div>
    </div>
  )
}

/** 다른 질문을 눌러 다시 본다 */
export function AiExamples({ demo }) {
  return (
    <div className="ai-examples" role="group" aria-label={tr('질문 예시')}>
      {demo.examples.map(({ label }, i) => (
        <button key={label} type="button" className={`chip ${i === demo.index ? 'on' : ''}`} aria-pressed={i === demo.index} onClick={() => demo.play(i)}>{label}</button>
      ))}
    </div>
  )
}
