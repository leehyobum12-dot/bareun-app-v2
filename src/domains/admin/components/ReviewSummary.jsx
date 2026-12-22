// 서류 심사 화면 위쪽의 처리 현황 (최근 30일)
import { useQuery } from '@tanstack/react-query'
import { Score } from './UsageParts'
import { insightsQuery } from '../api/admin.api'
import { count, waited } from '../lib/usageFormat'
import '../pages/usage.css'

export default function ReviewSummary() {
  const { data: result } = useQuery(insightsQuery(30))
  if (!result) return null // 통계를 못 불러와도 심사는 할 수 있어야 한다
  const r = result.data.reviews
  const done = r.approved + r.rejected
  return (
    <div className="usage-tiles usage-scores">
      <Score icon="file-check" label="심사할 신청" value={r.pending} unit="건" note={r.drafts > 0 ? `서류를 쓰는 중 ${count(r.drafts)}건` : undefined} />
      <Score icon="calendar" label="가장 오래 기다린 신청" text={r.pending > 0 ? waited(r.oldest_seconds) : '없음'} />
      <Score icon="chart" label="평균 처리 시간" text={done > 0 ? waited(r.avg_seconds) : '기록 없음'} note="최근 30일, 신청부터 결과까지" />
      <Score icon="check" label="처리한 심사" value={done} unit="건" note={`최근 30일, 승인 ${count(r.approved)}건 · 반려 ${count(r.rejected)}건`} />
    </div>
  )
}
