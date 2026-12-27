// 작업 기록: 관리자가 언제 무엇을 바꿨는지. 접속과 개인정보 조회 기록은 보안 화면에 있다
import { Navigate, useSearchParams } from 'react-router-dom'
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
  const [params] = useSearchParams()
  if (params.get('view') === 'access') return <Navigate to="/admin/security?view=access" replace /> // 예전 주소
  return (
    <>
      <AdminPageHead title="작업 기록" onRefresh={() => queryClient.invalidateQueries({ queryKey: KEY })} refreshing={fetching} />
      <main className="usage">
        <Card title="관리자가 한 일" sub="식당을 고치거나 숨긴 일은 되돌릴 수 있어요"><LogList /></Card>
      </main>
    </>
  )
}
