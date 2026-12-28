// 작업 기록: 관리자가 언제 무엇을 바꿨는지. 접속과 개인정보 조회 기록은 보안 화면에 있다
import { useState } from 'react'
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
  const [auto, setAuto] = useState(false) // 수집 저장소가 저절로 채운 것. 한 번에 수만 줄이라 기본으로 숨긴다
  if (params.get('view') === 'access') return <Navigate to="/admin/security?view=access" replace /> // 예전 주소
  return (
    <>
      <AdminPageHead title="작업 기록" onRefresh={() => queryClient.invalidateQueries({ queryKey: KEY })} refreshing={fetching} />
      <main className="usage">
        <Card title="관리자가 한 일" sub="식당을 고치거나 숨긴 일은 되돌릴 수 있어요">
          <label className="tool-check">
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            <span>공공자료로 저절로 채운 것도 보기 (식당별 기록에는 늘 나와요)</span>
          </label>
          <LogList auto={auto} />
        </Card>
      </main>
    </>
  )
}
