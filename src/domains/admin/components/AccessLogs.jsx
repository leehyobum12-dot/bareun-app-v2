// 개인정보 조회 기록: 누가 언제 어디서 회원 · 사장님의 정보를 열어 봤는지. 한 달에 한 번 점검한다
import { useInfiniteQuery } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import { AdminApi } from '../api/admin.api'
import { ACCESS_ACTIONS } from '../lib/toolNames'
import { count, deviceLabel, timeLabel } from '../lib/usageFormat'
import { Card } from './UsageParts'

const PAGE = 30
const place = (ip) => ip ?? '알 수 없는 곳'

export default function AccessLogs() {
  const { data, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['admin', 'logs', 'access'],
    queryFn: ({ pageParam }) => AdminApi.getAccessLogs(pageParam),
    initialPageParam: null,
    getNextPageParam: ({ rows }) => (rows.length === PAGE ? rows.at(-1).id : undefined),
    staleTime: 0,
  })
  if (isError && !data) return <Card title="개인정보 조회 기록"><p className="usage-none">조회 기록을 불러오지 못했어요. <button type="button" className="tool-link" onClick={() => refetch()}>다시 시도</button></p></Card>
  if (!data) return <Card title="개인정보 조회 기록"><p className="usage-none">불러오는 중…</p></Card>
  const { places } = data.pages[0]
  const rows = data.pages.flatMap((page) => page.rows)
  return (
    <>
      <Card title="최근 30일 동안 접속한 곳" sub="집, 회사, 휴대폰처럼 내가 쓴 곳만 있는지 보세요. 통신사에 따라 같은 기기도 주소가 바뀔 수 있어요">
        {!places.length ? <p className="usage-none">최근 30일 동안 기록이 없어요.</p> : (
          <ul className="status-list">
            {places.map((p) => (
              <li key={p.ip ?? ''}>
                <div>
                  <strong className="tool-ip">{place(p.ip)}</strong>
                  {p.fresh && <span className="status-tone warn">처음 온 곳</span>}
                </div>
                <small>{count(p.n)}번{p.night > 0 && ` · 밤 12시~오전 6시 ${count(p.night)}번`} · 마지막 {timeLabel(p.last)}</small>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="개인정보를 열어 본 기록" sub="2년 동안 고치거나 지울 수 없어요. Supabase에서 직접 본 것은 여기에 남지 않아요">
        {!rows.length ? <p className="usage-none">아직 기록이 없어요.</p> : (
          <ul className="status-list">
            {rows.map((l) => (
              <li key={l.id}>
                <div>
                  <span className="status-kind">{ACCESS_ACTIONS[l.action] ?? l.action}</span>
                  {l.people > 0 && <small>회원 {count(l.people)}명의 정보</small>}
                </div>
                <small>{timeLabel(l.at)} · {l.admin ?? '탈퇴한 관리자'} · {deviceLabel(l.device)} · <span className="tool-ip">{place(l.ip)}</span></small>
              </li>
            ))}
          </ul>
        )}
        {hasNextPage && <Button variant="ghost" block disabled={isFetchingNextPage} onClick={() => fetchNextPage()} style={{ marginTop: 16 }}>{isFetchingNextPage ? '불러오는 중…' : '더 보기'}</Button>}
      </Card>
    </>
  )
}
