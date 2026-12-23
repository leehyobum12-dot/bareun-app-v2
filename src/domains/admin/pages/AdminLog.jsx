// 작업 기록: 누가 언제 무엇을 바꿨는지
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import AdminPageHead from '../components/AdminPageHead'
import LogList from '../components/LogList'
import { Card } from '../components/UsageParts'
import './usage.css'
import './status.css'
import './tools.css'

const KEY = ['admin', 'logs']

export default function AdminLog() {
  const queryClient = useQueryClient()
  const fetching = useIsFetching({ queryKey: KEY }) > 0
  return (
    <>
      <AdminPageHead title="작업 기록" onRefresh={() => queryClient.invalidateQueries({ queryKey: KEY })} refreshing={fetching} />
      <main className="usage">
        <Card title="관리자가 한 일" sub="식당을 고치거나 숨긴 일은 되돌릴 수 있어요"><LogList /></Card>
      </main>
    </>
  )
}
