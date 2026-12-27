// 관리자 계정이 로그인되어 있는 곳. 모르는 곳이면 바로 로그아웃시킨다
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import LogoutOthers from '@/shared/ui/LogoutOthers'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { useToast } from '@/shared/ui/ToastProvider'
import { AdminApi } from '../api/admin.api'
import { deviceLabel, timeLabel } from '../lib/usageFormat'
import { Card } from './UsageParts'

const KEY = ['admin', 'sessions']

export default function Sessions() {
  const confirm = useConfirm()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const { data, isError, refetch } = useQuery({ queryKey: KEY, queryFn: AdminApi.getSessions, staleTime: 0 })

  const end = async (s) => {
    const name = deviceLabel(s.device)
    if (!(await confirm(`${name}에서 로그아웃할까요?\n그 기기의 관리자 화면은 바로 막히고, 열려 있던 손님 화면은 1시간 안에 닫힙니다.`, { danger: true, confirmLabel: '로그아웃' }))) return
    setBusy(true)
    try {
      const ended = await AdminApi.endSession(s.id)
      toast.success(ended ? `${name}에서 로그아웃했습니다.` : '이미 로그아웃된 곳입니다.')
      queryClient.invalidateQueries({ queryKey: ['admin', 'logs'] })
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
    refetch()
  }

  return (
    <Card title="로그인한 곳" sub="모르는 기기가 있으면 로그아웃하고, 로그인에 쓰는 구글이나 카카오 비밀번호를 바꾸세요">
      {isError && !data && <p className="usage-none">로그인한 곳을 불러오지 못했어요. <button type="button" className="tool-link" onClick={() => refetch()}>다시 시도</button></p>}
      <ul className="gate-devices">
        {data?.map((s) => (
          <li key={s.id}>
            <span>
              <strong>{deviceLabel(s.device)}</strong>
              <small>{s.current ? '지금 쓰는 기기' : `마지막 사용 ${timeLabel(s.seen)}`}</small>
              <small>{[`${timeLabel(s.since)} 로그인`, s.ip && `인터넷 주소 ${s.ip}`, !s.verified && '인증 번호는 넣지 않음'].filter(Boolean).join(' · ')}</small>
            </span>
            {!s.current && <Button size="sm" variant="ghost" disabled={busy} aria-label={`${deviceLabel(s.device)} 로그아웃`} onClick={() => end(s)}>로그아웃</Button>}
          </li>
        ))}
      </ul>
      {/* 목록을 불러오지 못해도 쓸 수 있어야 한다 */}
      {data?.length !== 1 && <div className="gate-row"><LogoutOthers onDone={refetch} /></div>}
    </Card>
  )
}
