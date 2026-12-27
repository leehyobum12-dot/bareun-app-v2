// 첫 화면의 '오늘 적은 것'과 '빠진 것'
import { Link } from 'react-router-dom'
import { Card } from '@/domains/admin/components/UsageParts'

const LINES = 8

export default function TodayList({ title, rows, action }) {
  if (!rows.length) return null
  return (
    <Card className="ow-list" title={title}>
      <ul className="team-list">
        {rows.slice(0, LINES).map((row) => (
          <li key={row.key}>
            <span className="sup-tag">{row.tag}</span>
            <span><strong>{row.title}</strong>{row.sub && <small>{row.sub}</small>}</span>
            <Link className="usage-more" to="/owner" state={{ view: row.view, target: row.target }}>{action}</Link>
          </li>
        ))}
      </ul>
      {rows.length > LINES && <p className="field-hint">{rows.length - LINES}건이 더 있어요.</p>}
    </Card>
  )
}
