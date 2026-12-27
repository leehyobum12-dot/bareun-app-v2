// src/domains/admin/pages/AdminRisks.jsx — 문제 예측: 앞으로 생길 수 있는 문제, 가까운 정도, 할 일
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ON_CLOUDFLARE } from '@/core/config/env'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import AdminPageHead from '../components/AdminPageHead'
import Tone, { TONES } from '../components/Tone'
import { Card } from '../components/UsageParts'
import { risksQuery } from '../api/admin.api'
import { askText, ASSUMED, LEVEL_NAMES, SITUATIONS, trafficAt, VISIT_STEPS } from '../lib/risks'
import { count } from '../lib/usageFormat'
import './usage.css'
import './status.css'
import './risks.css'

function summary(risks) {
  const [bad, warn] = ['bad', 'warn'].map((level) => risks.filter((r) => r.level === level).length)
  if (bad) return ['bad', `지금 준비할 문제가 ${bad}가지 있어요`, warn ? `미리 볼 것도 ${warn}가지 있어요. 위에서부터 하나씩 해결하세요.` : '아래에서 할 일을 확인하세요.']
  if (warn) return ['warn', `급한 문제는 없고, 미리 볼 것이 ${warn}가지 있어요`, '손님이 늘기 전에 하나씩 해결하면 돼요.']
  return ['good', '곧 막힐 것으로 보이는 문제가 없어요', '일주일에 한 번 들러 확인하세요.']
}

const Links = ({ links }) => links.map(({ label, href, to, state }) => (href
  ? <a key={label} className="btn btn-ghost btn-sm" href={href} target="_blank" rel="noreferrer">{label}</a>
  : <Link key={label} className="btn btn-ghost btn-sm" to={to} state={state}>{label}</Link>))

function Risk({ risk }) {
  const toast = useToast()
  const copy = () => navigator.clipboard.writeText(askText(risk))
    .then(() => toast.success('복사했습니다. Claude와의 채팅에 붙여 넣으세요.'), () => toast.error('복사하지 못했습니다. 화면을 찍어 보내 주세요.'))
  return (
    <li>
      <div className="risk-head"><h3>{risk.name}</h3><Tone tone={risk.level}>{LEVEL_NAMES[risk.level]}</Tone></div>
      <p>{risk.near}</p>
      {risk.facts.map((f) => <small key={f}>{f}</small>)}
      <dl>
        <div><dt>그냥 두면</dt><dd>{risk.effect}</dd></div>
        <div><dt>할 일</dt><dd><ol>{risk.todo.map((t) => <li key={t}>{t}</li>)}</ol></dd></div>
      </dl>
      <div className="status-buttons">
        <Button size="sm" variant={risk.level === 'bad' ? 'primary' : 'soft'} onClick={copy}>Claude에게 보낼 내용 복사</Button>
        <Links links={risk.links} />
      </div>
    </li>
  )
}

function Risks({ risks }) {
  const open = risks.filter((r) => r.level === 'bad' || r.level === 'warn')
  const rest = risks.filter((r) => !open.includes(r))
  return (
    <Card title="생길 수 있는 문제" sub="지금 숫자로 계산했고, 급한 것부터 나와요" wide>
      {open.length > 0 && <ul className="risk-list">{open.map((r) => <Risk key={r.key} risk={r} />)}</ul>}
      {rest.length > 0 && (
        <details className="usage-table risk-rest" open={!open.length}>
          <summary>나머지 {rest.length}가지 보기</summary>
          <ul className="risk-list">{rest.map((r) => <Risk key={r.key} risk={r} />)}</ul>
        </details>
      )}
    </Card>
  )
}

function Traffic() {
  const [perDay, setPerDay] = useState(1000)
  const rows = trafficAt(perDay, { onCloudflare: ON_CLOUDFLARE })
  const over = rows.filter((r) => r.share > 1)
  return (
    <Card title="손님이 늘면 무엇부터 막힐까" sub="하루 방문 수를 눌러 보세요" wide>
      <div className="risk-steps" role="group" aria-label="하루 방문 수">
        {VISIT_STEPS.map((n) => <button key={n} type="button" className={`chip ${n === perDay ? 'on' : ''}`} aria-pressed={n === perDay} onClick={() => setPerDay(n)}>{count(n)}회</button>)}
      </div>
      <p className="risk-answer" role="status">
        {over.length
          ? <>하루 {count(perDay)}회면 <b>{over[0].name}</b>부터 막혀요. 한도를 넘는 것은 모두 {over.length}가지예요.</>
          : <>하루 {count(perDay)}회까지는 한도를 넘는 것이 없어요. 가장 많이 차는 것은 {rows[0].name}이에요.</>}
      </p>
      <ol className="usage-rank risk-caps">
        {rows.map((r) => (
          <li key={r.key}>
            <div><span>{r.name}</span><strong>{r.share > 1 ? '한도 넘음' : `${Math.max(1, Math.round(r.share * 100))}%`}</strong></div>
            <div className={`usage-meter ${r.share >= 0.8 ? 'high' : ''}`} aria-hidden="true"><i style={{ width: `${Math.min(100, r.share * 100)}%` }} /></div>
            <small>{r.limit} · 하루 약 {count(r.max)}회까지{r.lasts && ` · 한 달 치를 약 ${r.lasts}일 만에 다 써요`}</small>
            {r.share >= 0.8 && <p>{r.effect} {r.fix}</p>}
          </li>
        ))}
      </ol>
      <p className="usage-help">
        어림한 숫자예요. 방문의 절반은 처음 온 손님이고, 처음 오면 파일 {ASSUMED.requests}개를, 방문마다 식당 자료 {ASSUMED.kilobytes}KB를 받고, {ASSUMED.perChat}번에 한 번 AI에게 묻고, 하루 방문의 {ASSUMED.busyHour * 100}%가 한 시간에 몰려 {ASSUMED.minutes}분씩 쓴다고 보았습니다. 한도는 지금 쓰는 무료 요금제 기준이고, 동시에 쓰는 사람은 운영 서버가 아닌 시험용 서버에서 확인한 값입니다.
      </p>
    </Card>
  )
}

const Situations = () => (
  <Card title="이런 일이 생기면" sub="상황을 눌러 지금 할 일과 미리 해 둘 일을 보세요" wide>
    <div className="risk-cases">
      {SITUATIONS.map((s) => (
        <details key={s.key}>
          <summary>{s.name}<Icon name="chevron-right" size={20} /></summary>
          <dl>
            <div><dt>알아채는 법</dt><dd>{s.sign}</dd></div>
            <div><dt>지금 할 일</dt><dd><ol>{s.now.map((t) => <li key={t}>{t}</li>)}</ol></dd></div>
            <div><dt>미리 해 둘 일</dt><dd>{s.before.join(' ')}</dd></div>
          </dl>
          <div className="status-buttons"><Links links={s.links} /></div>
        </details>
      ))}
    </div>
  </Card>
)

export default function AdminRisks() {
  const { data: risks, isError, error, isFetching, dataUpdatedAt, refetch } = useQuery(risksQuery)
  const [tone, title, note] = risks ? summary(risks) : []
  return (
    <>
      <AdminPageHead title="문제 예측" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        <div className="usage-body">
          {risks ? (
            <>
              <section className={`status-now ${tone}`} role="status">
                <Icon name={TONES[tone][0]} size={28} />
                <div><h2>{title}</h2><p>{note}</p></div>
              </section>
              <Risks risks={risks} />
            </>
          ) : isError ? (
            <EmptyState title="지금 숫자를 불러오지 못했어요" description={`${error.message} 아래의 상황별 할 일은 그대로 볼 수 있어요.`} actionLabel="다시 시도" onAction={() => refetch()} />
          ) : <div className="ow-loading">불러오는 중…</div>}
          <Traffic />
          <Situations />
        </div>
      </main>
    </>
  )
}
