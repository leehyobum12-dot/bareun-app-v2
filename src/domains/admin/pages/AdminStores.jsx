// src/domains/admin/pages/AdminStores.jsx — 손님에게 보이는 식당의 정보가 얼마나 채워졌는지
import InsightsPage from '../components/InsightsPage'
import { Card, Score } from '../components/UsageParts'
import { count, percent } from '../lib/usageFormat'

const FIELDS = [
  ['sodium', '나트륨 함량'], ['phone', '전화번호'], ['hours', '영업시간'], ['closed_days', '휴무일'],
  ['reserve', '예약 링크'], ['menu', '대표 메뉴'], ['certs', '인증 마크'], ['location', '지도 위치'],
]

function Stores({ data }) {
  const { stores, ...filled } = data.filled
  const rows = FIELDS.map(([key, name]) => ({ key, name, n: filled[key] })).sort((a, b) => a.n - b.n)
  const total = rows.reduce((sum, r) => sum + r.n, 0)
  return (
    <>
      <div className="usage-tiles usage-scores">
        <Score main icon="map-pin" label="손님에게 보이는 식당" value={stores} unit="곳" />
        <Score icon="user" label="사장님이 연동한 식당" value={data.service.owned_stores} unit="곳" />
        <Score icon="check" label="정보 채움률" value={percent(total, stores * FIELDS.length)} unit="%" note={`${FIELDS.length}가지 정보 평균`} />
        <Score icon="drop" label="나트륨이 비어 있는 식당" value={stores - filled.sodium} unit="곳" />
      </div>
      <Card title="정보별 채움률" sub="많이 비어 있는 것부터" wide>
        <ol className="usage-rank usage-fill">
          {rows.map(({ key, name, n }) => (
            <li key={key}>
              <div><span>{name}</span><strong>{percent(n, stores)}%</strong></div>
              <div className="usage-meter" aria-hidden="true"><i style={{ width: `${percent(n, stores)}%` }} /></div>
              <small>{n === stores ? '모두 채움' : `${count(stores - n)}곳 비어 있음`}</small>
            </li>
          ))}
        </ol>
      </Card>
    </>
  )
}

export default function AdminStores() {
  return <InsightsPage title="정보 채움률" ranged={false}>{(data) => <Stores data={data} />}</InsightsPage>
}
