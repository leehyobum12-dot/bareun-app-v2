// 내 등급: 등급이 오를수록 반찬이 느는 밥상과 다음 등급까지 남은 점수
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import GradeMark from './mobile/GradeMark'
import { GRADES } from '../lib/stamps'
import { rich, tr } from '@/core/i18n'

const SIDES = ['fish', 'salad', 'soup', 'meat', 'porridge', 'noodle', 'snack', 'sushi', 'jajang']

function Table({ sides }) {
  return (
    <div className={`gr-table ${sides < 0 ? 'none' : ''}`} aria-hidden="true">
      <Dish kind="rice" />
      {SIDES.slice(0, Math.max(0, sides)).map((kind, i) => (
        <span key={kind} style={{ '--turn': `${(360 / sides) * i}deg` }}><Dish kind={kind} /></span>
      ))}
    </div>
  )
}

/** marks: 휴대폰은 단계를 작은 밥상 그림으로 보여 준다 */
export default function GradeCard({ grade, marks }) {
  const { points, now, next, left } = grade
  return (
    <section className="gr-card" aria-label={tr('내 등급')}>
      <Table sides={now ? now.sides : -1} />
      <h2><small>{tr('내 등급')}</small>{now ? tr(now.name) : tr('아직 빈 밥상이에요')}</h2>
      {next ? (
        <>
          <progress className="gr-bar" max={next.min} value={points} aria-label={tr('{name}까지', { name: tr(next.name) })} />
          <p>{now ? <>{rich('<b>{name}</b>까지 <b>{left}점</b> 남았어요', { name: tr(next.name), left })}</> : <>{rich('한 번 다녀오면 <b>{name}</b>부터 시작해요', { name: tr(next.name) })}</>}</p>
        </>
      ) : <p>{rich('모든 반찬을 다 차렸어요. 지금까지 <b>{points}점</b>', { points })}</p>}

      <ol className="gr-steps">
        {GRADES.map((g) => (
          <li key={g.name} className={points >= g.min ? 'on' : ''} aria-current={g === now ? 'step' : undefined}>
            {marks ? <GradeMark sides={g.sides} /> : <i>{points >= g.min ? <Icon name="check" size={16} /> : null}</i>}{tr(g.name)}<small>{tr('{min}점', { min: g.min })}</small>
          </li>
        ))}
      </ol>
      <p className="gr-rule">{tr('다녀올 때마다 1점, 처음 간 식당이면 2점이에요. 오래 쉬어도 등급은 내려가지 않아요.')}</p>
    </section>
  )
}
