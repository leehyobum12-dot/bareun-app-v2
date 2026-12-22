// 이용 분석 그래프. 한 가지 값만 그리므로 색은 하나이고, 정확한 값은 말풍선과 표에서 읽는다
import { useLayoutEffect, useRef, useState } from 'react'

const HEIGHT = 200
const PAD = { top: 14, right: 14, bottom: 28, left: 46 }

/** 눈금을 1·2·5 단위의 깔끔한 수로 나눈다. 시간은 초·분 단위에 맞춘다 */
function ticksFor(max, isTime) {
  const steps = isTime ? [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200] : []
  for (let p = 1; p < 1e9; p *= 10) if (!isTime) steps.push(p, 2 * p, 5 * p)
  const step = steps.find((s) => max / s <= 4) ?? Math.ceil(max / 4)
  const top = Math.max(1, Math.ceil(max / step))
  return Array.from({ length: top + 1 }, (_, i) => i * step)
}

function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

/**
 * 시간 순서 그래프
 * @param {{ points: { label: string, short: string, value: number }[], format: Function, isTime?: boolean, kind: 'line'|'bar', label: string }} props
 */
export function TimeChart({ points, format, isTime = false, kind, label }) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState(null)

  const ticks = ticksFor(Math.max(...points.map((p) => p.value)), isTime)
  const top = ticks[ticks.length - 1]
  const plotW = Math.max(0, width - PAD.left - PAD.right)
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const slot = plotW / points.length
  const x = (i) => PAD.left + (kind === 'bar' ? slot * (i + 0.5) : points.length > 1 ? (plotW * i) / (points.length - 1) : plotW / 2)
  const y = (v) => PAD.top + plotH * (1 - v / top)
  const base = PAD.top + plotH
  const barW = Math.min(24, Math.max(2, slot - 2))
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join('')
  // 날짜 글자가 서로 닿지 않을 만큼만 적는다
  const every = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotW / 52))))

  const point = (e) => {
    const px = e.clientX - ref.current.getBoundingClientRect().left - PAD.left
    const i = kind === 'bar' ? Math.floor(px / slot) : Math.round((px / plotW) * (points.length - 1))
    setActive(Math.min(points.length - 1, Math.max(0, i)))
  }
  const onKeyDown = (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!move) return
    e.preventDefault()
    setActive((i) => Math.min(points.length - 1, Math.max(0, (i ?? points.length - 1) + move)))
  }
  const now = points[active]

  return (
    <div
      ref={ref}
      className="usage-plot"
      role="group"
      tabIndex={0}
      aria-label={`${label}. 왼쪽, 오른쪽 화살표 키로 값을 읽을 수 있습니다`}
      onPointerMove={point}
      onPointerDown={point}
      onPointerLeave={() => setActive(null)}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive(points.length - 1)}
      onBlur={() => setActive(null)}
      onKeyDown={onKeyDown}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line className="usage-grid" x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
              <text className="usage-tick" x={PAD.left - 8} y={y(t) + 4} textAnchor="end">{format(t)}</text>
            </g>
          ))}
          {points.map((p, i) => i % every === 0 && (
            <text key={p.label} className="usage-tick" x={x(i)} y={HEIGHT - 8} textAnchor="middle">{p.short}</text>
          ))}
          {kind === 'bar'
            ? points.map((p, i) => {
                const h = base - y(p.value)
                const r = Math.min(4, barW / 2, h)
                return h > 0 && (
                  <path key={p.label} className={active === i ? 'usage-bar on' : 'usage-bar'}
                    d={`M${x(i) - barW / 2},${base}v${r - h}q0,${-r} ${r},${-r}h${barW - 2 * r}q${r},0 ${r},${r}v${h - r}z`} />
                )
              })
            : (
              <>
                <path className="usage-area" d={`${line}L${x(points.length - 1)},${base}L${x(0)},${base}z`} />
                <path className="usage-line" d={line} />
                {now && <line className="usage-cross" x1={x(active)} x2={x(active)} y1={PAD.top} y2={base} />}
                <circle className="usage-dot" r="5" cx={x(active ?? points.length - 1)} cy={y((now ?? points[points.length - 1]).value)} />
              </>
            )}
        </svg>
      )}
      <div className="usage-tip" role="status" hidden={!now}
        style={now && { left: Math.min(width - 76, Math.max(76, x(active))) }}>
        {now && <><strong>{format(now.value)}</strong><span>{now.label}</span></>}
      </div>
    </div>
  )
}

/**
 * 많은 순서로 늘어놓는 가로 막대
 * @param {{ rows: { key: string|number, name: string, count: number, note?: string }[], total?: number, unit: string }} props total을 주면 비율도 적는다
 */
export function RankBars({ rows, total, unit, empty }) {
  if (!rows.length) return <p className="usage-none">{empty}</p>
  const max = rows[0].count
  return (
    <ol className="usage-rank">
      {rows.map((r) => (
        <li key={r.key}>
          <div>
            <span>{r.name}</span>
            <strong>{total ? `${Math.round((r.count / total) * 100)}%` : `${r.count.toLocaleString('ko-KR')}${unit}`}</strong>
          </div>
          <i style={{ width: `${Math.max(1, (r.count / max) * 100)}%` }} aria-hidden="true" />
          {(total || r.note) && <small>{total ? `${r.count.toLocaleString('ko-KR')}${unit}` : r.note}</small>}
        </li>
      ))}
    </ol>
  )
}

const CIRCLE = 2 * Math.PI * 52

/**
 * 전체에서 차지하는 비율. 색만으로 구분하지 않게 이름과 비율을 옆에 적는다
 * @param {{ rows: { key: string, name: string, count: number, rest?: boolean }[], label: string, unit: string }} props
 */
export function Donut({ rows, label, unit }) {
  const total = rows.reduce((sum, r) => sum + r.count, 0)
  const color = (r, i) => (r.rest ? 'var(--ink-300)' : `var(--chart-${i + 1})`)
  const lengths = rows.map((r) => (r.count / total) * CIRCLE)
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0))
  const gap = rows.length > 1 ? 2 : 0
  return (
    <div className="usage-donut">
      <div>
        <svg viewBox="0 0 128 128" aria-hidden="true">
          {rows.map((r, i) => (
            <circle key={r.key} cx="64" cy="64" r="52" fill="none" strokeWidth="20" transform="rotate(-90 64 64)"
              stroke={color(r, i)} strokeDasharray={`${Math.max(0.5, lengths[i] - gap)} ${CIRCLE}`} strokeDashoffset={-starts[i]}>
              <title>{`${r.name} ${r.count.toLocaleString('ko-KR')}${unit}`}</title>
            </circle>
          ))}
        </svg>
        <p><small>{label}</small><strong>{total.toLocaleString('ko-KR')}{unit}</strong></p>
      </div>
      <ul>
        {rows.map((r, i) => (
          <li key={r.key}>
            <i style={{ background: color(r, i) }} aria-hidden="true" />
            <span>{r.name}<small>{r.count.toLocaleString('ko-KR')}{unit}</small></span>
            <strong>{Math.round((r.count / total) * 100)}%</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}
