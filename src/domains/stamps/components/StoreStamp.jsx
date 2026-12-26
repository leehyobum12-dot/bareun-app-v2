// 가게 상세의 '저장'과 '다녀왔어요', 그리고 이 식당의 단골 도장판
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useStamps } from '../hooks/useStamps'
import { gradeOf, REGULAR } from '../lib/stamps'
import DiarySheet from './DiarySheet'
import './stamps.css'
import { tr } from '@/core/i18n'

const CELLS = [1, 2, 3]

export default function StoreStamp({ storeId, onJoin }) {
  const { data, isError, refetch, signedIn, busy, save, visit, removeVisit } = useStamps()
  const [written, setWritten] = useState(null) // 방금 남긴 기록. 있으면 한 줄 적는 창을 연다
  const saved = Boolean(data?.saved.some((s) => s.id === storeId))
  const visits = data?.places.find((p) => p.id === storeId)?.visits ?? 0
  const today = data?.recent.find((v) => v.store.id === storeId && v.on === data.today)
  const waiting = busy || (signedIn && !data)
  const grade = data && gradeOf(data)
  const next = REGULAR.find((n) => visits < n)

  if (isError && !data) {
    return (
      <p className="st-fail">{tr('저장과 기록을 불러오지 못했어요.')}<button type="button" onClick={() => refetch()}>{tr('다시 시도')}</button></p>
    )
  }
  return (
    <section className="st-store" aria-label={tr('저장과 다녀온 기록')}>
      <div className="st-buttons">
        <Button variant="soft" className={saved ? 'st-saved' : ''} aria-pressed={saved} disabled={waiting}
          onClick={() => (signedIn ? save(storeId, !saved) : onJoin())}>
          <Icon name="bookmark" size={20} />{saved ? tr('저장함') : tr('저장')}
        </Button>
        <Button variant="soft" disabled={waiting || Boolean(today)} onClick={() => (signedIn ? visit(storeId, setWritten) : onJoin())}>
          <Icon name="check" size={20} />{today ? tr('오늘 다녀옴') : tr('다녀왔어요')}
        </Button>
      </div>

      {(saved || visits > 0) && (
        <div className="st-board">
          <strong>{visits >= REGULAR[0] ? tr('단골 식당이에요 · {visits}번', { visits }) : visits ? tr('{visits}번 다녀왔어요', { visits }) : tr('저장한 식당이에요')}</strong>
          {visits < REGULAR[0] && (
            <ol className="st-cells">
              <li className={saved ? 'on' : ''}><i><Icon name="bookmark" size={22} /></i>{tr('저장')}</li>
              {CELLS.map((n) => (
                <li key={n} className={visits >= n ? 'on' : ''}><i>{visits >= n ? <Icon name="check" size={22} /> : n}</i>{tr('{n}번째', { n })}</li>
              ))}
            </ol>
          )}
          <p>
            {next ? (visits >= REGULAR[0] ? tr('{left}번 더 다녀오면 단골 {next}번 도장을 받아요.', { left: next - visits, next }) : tr('{left}번 더 다녀오면 단골 도장을 받아요.', { left: next - visits })) : tr('가장 높은 단골 도장을 받았어요.')}
            {today && <button type="button" disabled={busy} onClick={() => removeVisit(today.id)}>{tr('오늘 기록 취소')}</button>}
          </p>
          {grade?.now && (
            <Link className="st-grade" to="/stamps">
              <span>{tr('내 등급')}{' '}<b>{tr(grade.now.name)}</b>{grade.next && tr(' · {name}까지 {left}점', { name: tr(grade.next.name), left: grade.left })}</span>
              <Icon name="chevron-right" size={18} />
            </Link>
          )}
        </div>
      )}
      {written && <DiarySheet entry={written} onClose={() => setWritten(null)} />}
    </section>
  )
}
