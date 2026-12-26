// 보안: 인증 번호를 보는 기기와 다른 곳의 로그인을 관리한다
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import { useToast } from '@/shared/ui/ToastProvider'
import AdminPageHead from '../components/AdminPageHead'
import EnrollDevice from '../components/EnrollDevice'
import LogoutOthers from '@/shared/ui/LogoutOthers'
import { Card } from '../components/UsageParts'
import { TwoStepApi } from '../api/twoStep.api'
import './usage.css'
import './status.css'
import './tools.css'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

const day = (at) => new Date(at).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })

export default function AdminSecurity() {
  const confirm = useConfirm()
  const { data: found, isError, isFetching, dataUpdatedAt, refetch } = useQuery({ queryKey: ['admin', 'devices'], queryFn: TwoStepApi.registrations, staleTime: 0 })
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
      <AdminPageHead title="보안" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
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
      </main>
    </>
  )
}
