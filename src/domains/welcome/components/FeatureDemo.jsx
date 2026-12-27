// 앱의 특징을 하나씩 보여 주는 움직이는 그림. 핸드폰과 PC가 함께 쓰고, 놓는 자리는 각 화면 CSS가 정한다
// 화면에 들어오면 한 번 움직이고 멈춘다. 차례와 시간은 FeatureDemo.css에 있다
import { useState } from 'react'
import Icon from '@/shared/ui/Icon'
import { DISH_SRC } from '@/shared/utils/dish'
import { tr } from '@/core/i18n'
import table from '../assets/table.svg'
import { useFirstView } from '../lib/useFirstView'
import './FeatureDemo.css'

const Plate = ({ kind }) => <img src={DISH_SRC[kind]} alt="" draggable="false" />

/** 고혈압을 고르면 짠 음식이 빠지고 나머지가 앞으로 온다 */
const PLATES = [['rice'], ['jajang', true], ['fish'], ['snack', true], ['salad'], ['noodle', true]]
function Health() {
  return (
    <div className="fd-health">
      <p className="fd-choice"><Icon name="check" size={18} strokeWidth={2.6} />{tr('고혈압')}</p>
      <ul>
        {PLATES.map(([kind, salty]) => (
          <li key={kind} className={salty ? 'fd-gone' : 'fd-stay'}><Plate kind={kind} />{salty && <span>{tr('고나트륨')}</span>}</li>
        ))}
      </ul>
    </div>
  )
}

/** 친구들의 표가 하나씩 모이고 가장 많이 받은 곳이 커진다. 숫자는 표가 들어오는 순서 */
const VOTES = [['noodle', [2]], ['meat', [1, 3, 5]], ['sushi', [4]]]
function Together() {
  return (
    <ul className="fd-together">
      {VOTES.map(([kind, votes]) => (
        <li key={kind} className={votes.length > 1 ? 'fd-top' : ''}>
          <Plate kind={kind} />
          <div>{votes.map((order) => <i key={order} style={{ '--order': order }}><Icon name="user" size={18} strokeWidth={2.4} /></i>)}</div>
          <b>{tr('{count}표', { count: votes.length })}</b>
        </li>
      ))}
    </ul>
  )
}

/** 다녀올수록 반찬이 늘고 등급 이름이 바뀐다. 이름과 반찬 수는 stamps의 GRADES와 같다 */
const SIDES = ['fish', 'salad', 'meat', 'porridge', 'soup']
const SEATS = [0, 144, 216, 72, 288]
function Stamps() {
  return (
    <div className="fd-stamps">
      <div className="fd-grades">{['한 그릇', '3첩 밥상', '5첩 밥상'].map((name) => <p key={name}>{tr(name)}</p>)}</div>
      <div className="fd-table">
        <img src={table} alt="" draggable="false" />
        <span className="fd-rice"><Plate kind="rice" /></span>
        {SIDES.map((kind, i) => <span key={kind} style={{ '--turn': `${SEATS[i]}deg` }}><Plate kind={kind} /></span>)}
      </div>
    </div>
  )
}

export const SCENES = { health: Health, together: Together, stamps: Stamps }

/** soon: 아직 준비 중인 기능 */
export default function FeatureDemo({ Scene, title, text, soon = false, wait = 0 }) {
  const [run, setRun] = useState(0) // 0이면 아직 보이지 않았다
  const ref = useFirstView(() => setRun(1), 0.6)
  return (
    <li className="fd">
      <div className="fd-stage" ref={ref}>
        <div key={run} className={`fd-scene ${run ? 'on' : ''}`} style={{ '--wait': `${run > 1 ? 0 : wait}s` }} aria-hidden="true"><Scene /></div>
      </div>
      <div className="fd-head">
        <h3>{title}{soon && <span className="fd-soon">{tr('예정')}</span>}</h3>
        <button type="button" className="fd-again" aria-label={tr('{title} 다시 보기', { title })} onClick={() => setRun(run + 1)}><Icon name="refresh" size={18} /></button>
      </div>
      <p>{text}</p>
    </li>
  )
}
