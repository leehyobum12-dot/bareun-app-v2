// 작업 기록: 누가 언제 무엇을 바꿨는지, 누구의 개인정보를 열어 봤는지
import { useSearchParams } from 'react-router-dom'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import AccessLogs from '../components/AccessLogs'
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
  const [params, setParams] = useSearchParams()
  const access = params.get('view') === 'access'
  return (
    <>
      <AdminPageHead title="작업 기록" onRefresh={() => queryClient.invalidateQueries({ queryKey: KEY })} refreshing={fetching} />
      <main className="usage">
        <div className="usage-bar-top">
          <div className="usage-seg" role="group" aria-label="기록 종류">
            <button aria-pressed={!access} onClick={() => setParams({}, { replace: true })}>바꾼 일</button>
            <button aria-pressed={access} onClick={() => setParams({ view: 'access' }, { replace: true })}>개인정보 조회</button>
          </div>
        </div>
        {access ? <AccessLogs /> : (
          <Card title="관리자가 한 일" sub="식당을 고치거나 숨긴 일은 되돌릴 수 있어요"><LogList /></Card>
        )}
      </main>
    </>
  )
}
