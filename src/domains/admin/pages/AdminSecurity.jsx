// 보안: 관리자 화면에 누가 들어올 수 있는지 정하고, 누가 어디서 들어와 개인정보를 봤는지 확인한다
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import { useToast } from '@/shared/ui/ToastProvider'
import AccessLogs from '../components/AccessLogs'
import AdminPageHead from '../components/AdminPageHead'
import EnrollDevice from '../components/EnrollDevice'
import SecurityChanges from '../components/SecurityChanges'
import LogoutOthers from '@/shared/ui/LogoutOthers'
import { Card } from '../components/UsageParts'
import { TwoStepApi } from '../api/twoStep.api'
import './usage.css'
import './status.css'
import './tools.css'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

const DEVICES = ['admin', 'devices']
const ACCESS = ['admin', 'logs', 'access']
const CHANGES = ['admin', 'security']
const day = (at) => new Date(at).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })

/** 인증 기기와 다른 곳의 로그인 */
function SignIn() {
  const confirm = useConfirm()
  const { data: found, isError, refetch } = useQuery({ queryKey: DEVICES, queryFn: TwoStepApi.registrations, staleTime: 0 })
  const data = found?.done
  const [adding, setAdding] = useState(false)
  const toast = useToast()

  const remove = async (d) => {
    if (!(await confirm(`'${d.friendly_name}' 기기를 지울까요?\n이 기기의 번호로는 더 들어올 수 없습니다.`, { danger: true, confirmLabel: '지우기' }))) return
    try {
      await TwoStepApi.remove(d.id)
      toast.success('기기를 지웠습니다.')
    } catch (e) { toast.error(e.message) }
    refetch()
  }
  const added = async () => { setAdding(false); toast.success('기기를 등록했습니다.'); await refetch() }

  return (
    <>
      <Card title="인증 번호를 보는 기기" sub="관리자 화면은 이 기기의 번호가 있어야 열려요">
        {isError && !data && <p className="usage-none">기기를 불러오지 못했어요. <button type="button" className="tool-link" onClick={() => refetch()}>다시 시도</button></p>}
        {data?.length === 1 && (adding || !found.unfinished.length) && <p className="status-tone warn">휴대폰을 잃어버리면 들어올 수 없어요. 다른 기기를 하나 더 등록해 두세요.</p>}
        {!adding && found?.unfinished.length > 0 && <p className="status-tone warn">번호를 넣지 않아 끝나지 않은 등록이 있어요. 인증 앱에 방금 생긴 줄을 지우고 다시 등록해 주세요.</p>}
        <ul className="gate-devices">
          {data?.map((d) => (
            <li key={d.id}>
              <span><strong>{d.friendly_name}</strong><small>{day(d.created_at)} 등록</small></span>
              {data.length > 1 && <Button size="sm" variant="ghost" onClick={() => remove(d)}>지우기</Button>}
            </li>
          ))}
        </ul>
        {data && data.length < 3 && (adding
          ? <EnrollDevice onDone={added} />
          : <Button variant="soft" onClick={() => setAdding(true)}>기기 더 등록하기</Button>)}
      </Card>
      <Card title="다른 곳의 로그인" sub="잃어버린 기기나 공용 컴퓨터에 로그인이 남아 있을 때 쓰세요">
        <div className="gate-row"><LogoutOthers /></div>
      </Card>
    </>
  )
}

export default function AdminSecurity() {
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const access = params.get('view') === 'access'
  const queryKey = access ? ACCESS : DEVICES
  const fetching = useIsFetching({ queryKey }) > 0
  return (
    <>
      <AdminPageHead title="보안" onRefresh={() => Promise.all([queryKey, CHANGES].map((key) => queryClient.invalidateQueries({ queryKey: key })))} refreshing={fetching} />
      <main className="usage">
        <SecurityChanges />
        <div className="usage-bar-top">
          <div className="usage-seg" role="group" aria-label="보안 종류">
            <button aria-pressed={!access} onClick={() => setParams({}, { replace: true })}>로그인 관리</button>
            <button aria-pressed={access} onClick={() => setParams({ view: 'access' }, { replace: true })}>접속 · 개인정보 조회</button>
          </div>
        </div>
        {access ? <AccessLogs /> : <SignIn />}
      </main>
    </>
  )
}
