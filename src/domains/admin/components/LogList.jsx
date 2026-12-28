// 작업 기록 목록. 식당 정보를 바꾼 일은 여기서 되돌린다
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import { useToast } from '@/shared/ui/ToastProvider'
import { AdminApi } from '../api/admin.api'
import { ACTIONS, FIELD_NAMES, fieldText, logTitle, UNDOABLE } from '../lib/toolNames'
import { timeLabel } from '../lib/usageFormat'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

const PAGE = 20

export default function LogList({ store = null, auto = false }) {
  const confirm = useConfirm()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const { data, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['admin', 'logs', store, auto],
    queryFn: ({ pageParam }) => AdminApi.getLogs({ store, before: pageParam, auto }),
    initialPageParam: null,
    getNextPageParam: (last) => (last.length === PAGE ? last.at(-1).id : undefined),
    staleTime: 0,
  })

  const undo = async (log) => {
    if (!(await confirm(`[${log.title}] 이 작업을 되돌릴까요?\n${ACTIONS[log.action]}`, { confirmLabel: '되돌리기' }))) return
    setBusy(true)
    try {
      await AdminApi.undo(log.id)
      toast.success('되돌렸습니다.')
      queryClient.invalidateQueries({ queryKey: ['admin'] })
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (isError && !data) return <p className="usage-none">작업 기록을 불러오지 못했어요. <button type="button" className="tool-link" onClick={() => refetch()}>다시 시도</button></p>
  if (!data) return <p className="usage-none">불러오는 중…</p>
  const logs = data.pages.flat()
  if (!logs.length) return <p className="usage-none">아직 기록이 없어요. 식당을 고치거나 문의를 처리하면 여기에 남아요.</p>
  return (
    <>
      <ul className="status-list">
        {logs.map((l) => (
          <li key={l.id}>
            <div>
              <span className="status-kind">{ACTIONS[l.action] ?? l.action}</span>
              {l.undone_at ? <small>되돌린 작업</small> : UNDOABLE.includes(l.action) && (
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => undo(l)}>되돌리기</Button>
              )}
            </div>
            <strong className="tool-log-title">
              {!store && l.target_id && /^(store|review)/.test(l.action) ? <Link to={`/admin/places/${l.target_id}`}>{l.title}</Link> : logTitle(l)}
            </strong>
            {l.after && !['store_hide', 'store_show'].includes(l.action) && (
              <dl className="tool-diff">
                {Object.keys(l.after).filter((k) => !['lat', 'lng'].includes(k)).map((k) => (
                  <div key={k}><dt>{FIELD_NAMES[k] ?? k}</dt><dd><s>{fieldText(k, l.before?.[k])}</s> → <b>{fieldText(k, l.after[k])}</b></dd></div>
                ))}
                {'lat' in l.after && <div><dt>지도 위치</dt><dd><b>옮김</b></dd></div>}
              </dl>
            )}
            {l.note && <small>메모: {l.note}</small>}
            <small>{timeLabel(l.at)}{/^(store_phone_hide|store_auto_|local_auto_)/.test(l.action) ? ' · 자동' : l.admin && ` · ${l.admin}`}</small>
          </li>
        ))}
      </ul>
      {hasNextPage && <Button variant="ghost" block disabled={isFetchingNextPage} onClick={() => fetchNextPage()} style={{ marginTop: 16 }}>{isFetchingNextPage ? '불러오는 중…' : '더 보기'}</Button>}
    </>
  )
}
