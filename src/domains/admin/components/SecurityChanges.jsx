// 보안 자동 점검: 5분마다 찾은 변화를 보여 주고, 아는 일이면 지운다
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { AdminApi, todoQuery } from '../api/admin.api'
import { SECURITY_KINDS } from '../lib/toolNames'
import { count, timeLabel } from '../lib/usageFormat'
import { Card } from './UsageParts'

const KEY = ['admin', 'security']
const STOPPED_MS = 60 * 60_000 // 5분마다 하는 점검이 이만큼 없으면 멈춘 것으로 본다

/** 같은 까닭끼리 묶는다. 표 하나를 더해도 여러 줄이 생긴다 */
function group(items) {
  const groups = new Map()
  for (const item of items) {
    const [added, help, gone] = SECURITY_KINDS[item.kind] ?? ['보안 설정이 바뀌었어요', '']
    const title = (item.state === 'gone' && gone) || added
    if (!groups.has(title)) groups.set(title, { title, help, items: [] })
    groups.get(title).items.push(item)
  }
  return [...groups.values()]
}

export default function SecurityChanges() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const { data, isError, refetch, dataUpdatedAt } = useQuery({ queryKey: KEY, queryFn: AdminApi.getSecurity, staleTime: 0, refetchInterval: 60_000 })

  const accept = async (items) => {
    setBusy(true)
    try {
      await AdminApi.acceptSecurity(items.map((i) => i.key))
      toast.success('확인했습니다. 작업 기록에 남았어요.')
      await Promise.all([refetch(), queryClient.invalidateQueries({ queryKey: todoQuery.queryKey })])
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }

  if (!data) {
    return isError ? <Card title="보안 자동 점검"><p className="usage-none">점검 결과를 불러오지 못했어요. <button type="button" className="tool-link" onClick={() => refetch()}>다시 시도</button></p></Card> : null
  }
  if (dataUpdatedAt - Date.parse(data.swept_at) > STOPPED_MS) {
    return (
      <section className="status-now warn" role="status">
        <Icon name="alert" size={28} /><div><h2>보안 자동 점검이 멈춰 있어요</h2><p>마지막 점검 {timeLabel(data.swept_at)}. 모니터링에서 서비스 상태를 확인하세요.</p></div>
      </section>
    )
  }
  if (!data.items.length) {
    return (
      <section className="status-now good" role="status">
        <Icon name="check" size={28} /><div><h2>확인할 보안 변화가 없어요</h2><p>5분마다 저절로 살펴봐요. 마지막 점검 {timeLabel(data.swept_at)}</p></div>
      </section>
    )
  }
  return (
    <Card title={`확인할 보안 변화 ${count(data.items.length)}가지`} sub="내가 했거나 Claude와 함께 고친 일이면 '아는 일이에요'를 누르세요" wide>
      <ul className="status-list">
        {group(data.items).map(({ title, help, items }) => (
          <li key={title}>
            <div className="security-row">
              <strong>{title}</strong>
              <Button size="sm" variant="ghost" disabled={busy} aria-label={`아는 일이에요: ${title}`} onClick={() => accept(items)}>아는 일이에요</Button>
            </div>
            <small>{[timeLabel(items[0].at), help].filter(Boolean).join(' · ')}</small>
            <ul className="security-names">{items.map((i) => <li key={i.key}>{i.name}</li>)}</ul>
          </li>
        ))}
      </ul>
      <p className="usage-help">모르는 일이면 아래 로그인 관리에서 <b>다른 기기 모두 로그아웃</b>을 누르고, 로그인에 쓰는 구글이나 카카오 비밀번호를 바꾼 뒤 Claude에게 알려 주세요.</p>
    </Card>
  )
}
