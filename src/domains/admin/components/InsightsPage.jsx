// 전체 성과, 가입·재방문, AI 채팅, 식당 정보 화면의 공용 틀: 기간, 불러오는 중, 오류를 한곳에서 다룬다
import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { USAGE_START, usageStarted } from '@/core/config/env'
import EmptyState from '@/shared/ui/EmptyState'
import AdminPageHead from './AdminPageHead'
import { RangePicker } from './UsageParts'
import { insightsQuery } from '../api/admin.api'
import { dayLabel } from '../lib/usageFormat'
import '../pages/usage.css'

/**
 * @param {{ title: string, ranged?: boolean, needsUsage?: boolean, children: (data: object, days: number) => React.ReactNode }} props
 * ranged: 기간을 고르는 화면. needsUsage: 방문 기록을 쓰는 화면 (모으기 전이면 알려 준다)
 */
export default function InsightsPage({ title, ranged = true, needsUsage = false, children }) {
  const [days, setDays] = useState(7)
  const { data: result, isError, error, isFetching, isPlaceholderData, dataUpdatedAt, refetch } = useQuery({
    ...insightsQuery(days),
    placeholderData: keepPreviousData, // 기간을 바꿀 때 화면이 비었다 다시 차지 않게 한다
  })
  return (
    <>
      <AdminPageHead title={title} updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        {ranged && <div className="usage-bar-top"><RangePicker days={days} onChange={setDays} /></div>}
        {needsUsage && !usageStarted() && (
          <p className="policy-notice">방문 기록은 {dayLabel(USAGE_START)}부터 모읍니다. 그 전까지 방문과 관련된 숫자는 0으로 나옵니다.</p>
        )}
        {isError && (!result || isPlaceholderData) ? (
          <EmptyState title="통계를 불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !result ? (
          <div className="ow-loading">불러오는 중…</div>
        ) : (
          <div className={`usage-body ${isPlaceholderData ? 'waiting' : ''}`} aria-busy={isPlaceholderData}>
            {children(result.data, result.days)}
          </div>
        )}
      </main>
    </>
  )
}
