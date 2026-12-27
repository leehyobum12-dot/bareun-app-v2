// 챙길 날짜 목록. 라운지 첫 화면과 '챙길 날짜' 화면이 함께 쓴다
import Button from '@/shared/ui/Button'
import { todayKst } from '@/shared/utils/day'
import { DeskApi } from '../api/desk.api'
import { useDeskSave } from '../hooks/useDesk'
import { dueText, leftText, toneOf } from '../lib/ownerDates'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

export default function DateList({ storeId, dates, onEdit }) {
  const confirm = useConfirm()
  const today = todayKst()
  const { busy, save } = useDeskSave(storeId)
  const finish = async (d) => {
    if (!d.every && !(await confirm(`‘${d.title}’을(를) 챙겼나요?\n\n한 번만 챙기는 것이라 목록에서 지워요.`, { confirmLabel: '챙겼어요' }))) return
    save(() => DeskApi.finishDate(d), (next) => (next ? `챙겼어요. 다음은 ${dueText(next)}이에요.` : '챙겼어요.'))
  }
  return (
    <ul className="desk-dates">
      {dates.map((d) => (
        <li key={d.id}>
          <button type="button" className="desk-date" onClick={() => onEdit(d.id)}>
            <strong>{d.title}</strong>
            <small>{dueText(d.due)}</small>
            <em className={`sup-tag ${toneOf(d.due, today)}`}>{leftText(d.due, today)}</em>
          </button>
          <Button size="sm" variant="soft" disabled={busy} onClick={() => finish(d)} aria-label={`${d.title} 챙겼어요`}>챙겼어요</Button>
        </li>
      ))}
    </ul>
  )
}
