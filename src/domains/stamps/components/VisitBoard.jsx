// 이 식당에 다녀온 횟수와 단골 도장. 다녀온 적이 없으면 자리를 차지하지 않는다
import { Link } from 'react-router-dom'
import Icon from '@/shared/ui/Icon'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { gradeOf, REGULAR } from '../lib/stamps'
import Seal from './mobile/Seal'
import './stamps.css'
import { tr } from '@/core/i18n'

const CELLS = [1, 2, 3]

/** stamps: useStamps()의 값. seals: 휴대폰은 칸을 도장 그림으로 채운다 */
export default function VisitBoard({ storeId, stamps, seals }) {
  const { data, busy, keep, removeVisit } = stamps
  const confirm = useConfirm()
  const visits = data?.places.find((p) => p.id === storeId)?.visits ?? 0
  if (!visits) return null
  const kind = data.saved.find((s) => s.id === storeId)?.kind
  const today = data.recent.find((v) => v.store.id === storeId && v.on === data.today)
  const grade = gradeOf(data)
  const next = REGULAR.find((n) => visits < n)
  const level = REGULAR.filter((n) => visits >= n).pop()
  const title = level ? tr('단골 도장을 받았어요 · {visits}번', { visits }) : tr('{visits}번 다녀왔어요', { visits })
  // 일기에 올린 사진은 되살릴 수 없어 먼저 묻는다
  const cancel = async () => {
    if (await confirm(tr('이 기록을 지울까요?\n일기에 적은 글과 사진도 함께 지워지고, 도장과 등급이 줄어들 수 있어요.'), { danger: true, confirmLabel: tr('지우기') })) removeVisit(today.id)
  }
  return (
    <div className="st-board">
      {seals && level ? <div className="seal-head"><Seal name="regular" level={level} /><strong>{title}</strong></div> : <strong>{title}</strong>}
      {visits < REGULAR[0] && (
        <ol className={seals ? 'seal-cells' : 'st-cells'}>
          {CELLS.map((n) => (
            <li key={n} className={visits >= n ? 'on' : ''}>{seals ? <Seal name={n === REGULAR[0] ? 'regular' : 'first'} on={visits >= n} /> : <i>{visits >= n ? <Icon name="check" size={22} /> : n}</i>}{tr('{n}번째', { n })}</li>
          ))}
        </ol>
      )}
      <p>
        {next ? (visits >= REGULAR[0] ? tr('{left}번 더 다녀오면 단골 {next}번 도장을 받아요.', { left: next - visits, next }) : tr('{left}번 더 다녀오면 단골 도장을 받아요.', { left: next - visits })) : tr('가장 높은 단골 도장을 받았어요.')}
        {today && <button type="button" disabled={busy} onClick={cancel}>{tr('오늘 기록 취소')}</button>}
      </p>
      {visits >= REGULAR[0] && kind !== 'regular' && <button type="button" className="sv-move" disabled={busy} onClick={() => keep(storeId, 'regular', true)}><Icon name="star" size={18} />{kind ? tr('관심에서 단골로 옮기기') : tr('단골에 저장하기')}</button>}
      {grade?.now && (
        <Link className="st-grade" to="/stamps">
          <span>{tr('내 등급')}{' '}<b>{tr(grade.now.name)}</b>{grade.next && tr(' · {name}까지 {left}점', { name: tr(grade.next.name), left: grade.left })}</span>
          <Icon name="chevron-right" size={18} />
        </Link>
      )}
    </div>
  )
}
