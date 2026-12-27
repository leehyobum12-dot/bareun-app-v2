// 가게 상세: 공공 자료에 적힌 영업시간이나 휴무 한 줄. 자료가 없으면 자리를 차지하지 않는다
import { factLines } from '../lib/facts'

export default function FactRow({ title, text, note }) {
  const lines = factLines(text)
  if (!lines.length) return null
  return (
    <div className="rd-row">
      <dt>{title}</dt>
      <dd>
        {lines.map((line, i) => <span key={i} lang={line.korean ? 'ko' : undefined}>{line.text}</span>)}
        {note && <small>{note}</small>}
      </dd>
    </div>
  )
}
