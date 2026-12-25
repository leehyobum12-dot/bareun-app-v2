// '문을 닫았어요' 신고의 근거. 숨길지는 관리자가 정하고, 여기서는 판단에 쓸 자료만 보여 준다
import { useQuery } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import { AdminApi } from '../api/admin.api'
import { timeLabel } from '../lib/usageFormat'

const NTS_NAMES = { match: '영업 중', mismatch: '정보가 맞지 않음', suspended: '휴업', closed: '폐업' }

export default function ClosedEvidence({ id }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ['admin', 'closed-evidence', id],
    queryFn: () => AdminApi.getClosedEvidence(id),
  })
  if (isError) {
    return <div className="tool-evidence"><p role="alert">폐업 근거를 불러오지 못했어요.</p><Button size="sm" variant="ghost" onClick={() => refetch()}>다시 불러오기</Button></div>
  }
  if (!data) return <p className="tool-hint" role="status">폐업 근거를 찾는 중…</p>

  const closed = data.rows.filter((r) => r.closed)
  return (
    <div className="tool-evidence">
      <strong>확인한 자료</strong>
      <ul>
        <li>
          {!data.rows.length ? '인허가 대조 결과에서 이 식당을 찾지 못했어요.'
            : closed.length ? <><b>인허가 자료에 폐업으로 나와요.</b> ({closed.map((r) => r.store_name).join(', ')})</>
              : '인허가 대조 결과에 폐업으로 나오지 않아요.'}
          {data.built_at && <small> · {timeLabel(data.built_at)}에 만든 자료</small>}
        </li>
        {data.owner && (
          <li>
            사장님이 연결된 가게예요. 숨기기 전에 사장님께 먼저 확인하세요.
            {data.nts && <small> · 심사 때 국세청: {NTS_NAMES[data.nts.result] ?? data.nts.result} ({timeLabel(data.nts.at)})</small>}
          </li>
        )}
      </ul>
      <p className="tool-hint">자료는 늦게 바뀔 수 있어요. 폐업으로 나와도 가게에 전화하거나 지도 앱에서 한 번 더 본 뒤 숨기세요.</p>
    </div>
  )
}
