// 라운지 맨 위: 오늘 영업. 자주 쓰는 두 가지는 한 번에 알리고, 나머지는 '손님에게 알리기'에서 한다
import Button from '@/shared/ui/Button'
import { todayKst } from '@/shared/utils/day'
import { noticeText } from '@/shared/utils/storeToday'
import { DeskApi } from '../api/desk.api'
import { useDeskSave } from '../hooks/useDesk'

export default function TodayCard({ storeId, desk, onTell }) {
  const { busy, save } = useDeskSave(storeId)
  const { today: notice, isLoading, isError, refetch } = desk
  const today = todayKst()
  if (isLoading) return <div className="skeleton desk-wait" role="status" aria-label="오늘 영업을 불러오는 중" />
  if (isError) {
    return (
      <section className="card desk-card ow-today">
        <p className="field-hint">오늘 영업과 챙길 날짜를 불러오지 못했어요.</p>
        <Button variant="ghost" block onClick={() => refetch()}>다시 시도</Button>
      </section>
    )
  }
  const now = notice && notice.from <= today
  const set = (status, message) => save(() => DeskApi.setToday(storeId, { status }), message)
  return (
    <section className="card desk-card ow-today" aria-label="오늘 영업">
      <div className="desk-today">
        <span className={`desk-dot ${now ? notice.status : 'open'}`} aria-hidden="true" />
        <div>
          <h3>{now ? noticeText(notice, today) : '오늘은 평소대로 영업해요'}</h3>
          <p className="field-hint">
            {now ? [notice.note, '손님에게 이렇게 보여요.'].filter(Boolean).join(' · ') : notice ? `${noticeText(notice, today)}. 손님에게 미리 알리고 있어요.` : '달라지면 눌러서 손님에게 알려 주세요.'}
          </p>
        </div>
      </div>
      <div className="desk-buttons">
        {notice
          ? <Button variant="soft" disabled={busy} onClick={() => set(null, '평소대로 영업한다고 바꿨어요.')}>{now ? '다시 영업해요' : '안내 지우기'}</Button>
          : (
            <>
              <Button variant="soft" disabled={busy} onClick={() => set('closed', '오늘 쉰다고 알렸어요.')}>오늘 쉬어요</Button>
              <Button variant="soft" disabled={busy} onClick={() => set('sold_out', '재료가 떨어졌다고 알렸어요.')}>재료가 떨어졌어요</Button>
            </>
          )}
        <Button variant="ghost" onClick={onTell}>{notice ? '안내 고치기' : '날짜나 시간 정해서 알리기'}</Button>
      </div>
    </section>
  )
}
