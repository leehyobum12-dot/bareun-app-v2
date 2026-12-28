// domains/restaurant/components/FactSource.jsx — 공공 지정·나트륨 칸 아래의 한 줄: 인증 명단을 받은 날과 자료 출처
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import LegalModal from '@/shared/ui/LegalModal'
import { DATA_SOURCES_DOC } from '@/shared/legal/dataSources'
import { dayWithYear } from '@/shared/utils/day'
import { tr } from '@/core/i18n'
import { RestaurantApi } from '../api/restaurant.api'

/**
 * 손님이 '공공 지정'과 '나트륨'을 얼마나 믿어도 되는지 바로 아래에서 알 수 있게 한다
 * - 날짜는 식당마다가 아니라 인증 명단 전체를 마지막으로 받은 날이다 (supabase/sql/data_dates.sql)
 * - 날짜를 못 받아도 출처 단추는 남긴다
 */
export default function FactSource() {
  const [open, setOpen] = useState(false)
  const { data } = useQuery({ queryKey: ['data-dates'], queryFn: RestaurantApi.getDataDates, staleTime: 3_600_000, retry: 1 })
  return (
    <p className="rd-source">
      {data?.certs && <span>{tr('인증 명단 {date} 기준', { date: dayWithYear(data.certs) })}</span>}
      <button type="button" onClick={() => setOpen(true)}>{tr('식당 정보 출처')}</button>
      {open && <LegalModal doc={DATA_SOURCES_DOC} onClose={() => setOpen(false)} above />}
    </p>
  )
}
