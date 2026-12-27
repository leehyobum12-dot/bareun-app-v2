// 가게 상세의 '다녀왔어요'. 남긴 뒤 한 줄 적는 창을 연다
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import DiarySheet from './DiarySheet'
import { tr } from '@/core/i18n'

/** stamps: useStamps()의 값. 나머지는 Button에 넘긴다 */
export default function VisitButton({ storeId, stamps, onJoin, ...props }) {
  const { data, signedIn, busy, visit } = stamps
  const [written, setWritten] = useState(null) // 방금 남긴 기록. 있으면 한 줄 적는 창을 연다
  const today = data?.recent.some((v) => v.store.id === storeId && v.on === data.today)
  const waiting = busy || (signedIn && !data)
  return (
    <>
      <Button variant="ghost" {...props} disabled={waiting || today} onClick={() => (signedIn ? visit(storeId, setWritten) : onJoin())}>
        <Icon name="check" size={20} />{today ? tr('오늘 다녀옴') : tr('다녀왔어요')}
      </Button>
      {written && <DiarySheet entry={written} onClose={() => setWritten(null)} />}
    </>
  )
}
