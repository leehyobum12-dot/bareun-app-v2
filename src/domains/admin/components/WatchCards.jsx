// 모니터링의 매일 살펴보기: 식당 자료, 자동 작업, 손님 움직임. 판단은 DB의 watch_items가 한다 (supabase/sql/data_watch.sql)
import Button from '@/shared/ui/Button'
import { USAGE_START, usageStarted } from '@/core/config/env'
import Tone from './Tone'
import { Card } from './UsageParts'
import { count, dayLabel, timeLabel } from '../lib/usageFormat'

const DAY = 86_400_000
const JOB_TONES = { ok: ['good'], new: ['none', '첫 실행 전'], failed: ['bad', '실패'], stopped: ['bad', '멈춤'] }
const isBroken = (job) => job.state === 'failed' || job.state === 'stopped'

/** 평소와 다른 것이 몇 가지인지 */
export function watchProblems(watch) {
  if (!watch) return 0
  return Number(watch.stores.dropped) + watch.sources.filter((s) => s.late).length
    + watch.jobs.filter(isBroken).length + watch.behaviour.filter((b) => b.state === 'low').length
}

const Row = ({ name, tone, state, children }) => (
  <li>
    <div><strong>{name}</strong><Tone tone={tone}>{state}</Tone></div>
    <small>{children}</small>
  </li>
)

function ago(at) {
  const days = Math.floor((Date.now() - Date.parse(at)) / DAY)
  return days ? `${days}일 전` : '하루 안'
}

function storeNote({ shown, before, before_day: day }) {
  if (before == null) return '내일부터 전날과 견줘요'
  if (shown === before) return `${dayLabel(day)}과 같아요`
  return `${dayLabel(day)} ${count(before)}곳에서 ${count(Math.abs(shown - before))}곳 ${shown > before ? '늘었어요' : '줄었어요'}`
}

const Sources = ({ stores, sources }) => (
  <Card title="식당 자료" sub="제때 새로 들어오는지, 식당이 갑자기 사라지지 않는지">
    <ul className="status-list">
      <Row name={`앱에 보이는 식당 ${count(stores.shown)}곳`} tone={stores.dropped ? 'warn' : 'good'} state={stores.dropped ? '줄었어요' : undefined}>
        {storeNote(stores)}
      </Row>
      {sources.map((s) => (
        <Row key={s.key} name={s.name} tone={!s.at ? 'none' : s.late ? 'warn' : 'good'} state={!s.at ? '기록 없음' : s.late ? '오래됐어요' : undefined}>
          {s.at && `마지막 자료 ${ago(s.at)} · `}{s.late ? s.help : `${s.max_days}일 넘게 새 자료가 없으면 알려요`}
        </Row>
      ))}
    </ul>
  </Card>
)

// DB의 watch_items가 아직 우리말 이름을 모르는 작업. 모르는 이름은 영어 그대로 온다
const JOB_NAMES = { 'access-log-cleanup': '오래된 접속기록 지우기', 'store-facts': '식당 메뉴와 영업시간 채우기' }
const jobRow = (j) => (
  <Row key={j.key} name={JOB_NAMES[j.name] ?? j.name} tone={JOB_TONES[j.state][0]} state={JOB_TONES[j.state][1]}>
    {j.note ?? (j.at ? `마지막 실행 ${timeLabel(j.at)}` : '최근 7일 동안 실행한 기록이 없어요')}
  </Row>
)

function Jobs({ jobs }) {
  const broken = jobs.filter(isBroken)
  const rest = jobs.filter((j) => !isBroken(j))
  return (
    <Card title="자동 작업" sub="사람이 누르지 않아도 정해진 시각에 도는 일">
      <p className="status-line">
        {broken.length ? <Tone tone="bad">{jobs.length}가지 가운데 {broken.length}가지에 문제가 있어요</Tone> : <Tone tone="good">{jobs.length}가지 모두 잘 돌고 있어요</Tone>}
      </p>
      {broken.length > 0 && <ul className="status-list">{broken.map(jobRow)}</ul>}
      {rest.length > 0 && (
        <details className="usage-table">
          <summary>{broken.length ? '나머지 보기' : '모두 보기'}</summary>
          <ul className="status-list">{rest.map(jobRow)}</ul>
        </details>
      )}
    </Card>
  )
}

const BEHAVIOUR = {
  collecting: (b) => ['none', '모으는 중', `14일 가운데 ${b.days}일 모았어요`],
  small: (b) => ['none', '아직 적어요', `평소 하루 ${count(b.usual)}${b.unit}. 20${b.unit}이 넘으면 견줘요`],
  ok: (b) => ['good', undefined, `평소 하루 ${count(b.usual)}${b.unit}`],
  low: (b) => ['warn', '줄었어요', `평소 하루 ${count(b.usual)}${b.unit}. 앱이 잘 열리는지, 이용 기록이 멈추지 않았는지 보세요`],
}
const Behaviour = ({ behaviour }) => (
  <Card title="손님 움직임" sub="어제를 그 앞 14일의 보통 날과 견줘요" wide>
    {!usageStarted() ? <p className="usage-none">{dayLabel(USAGE_START)}부터 모으고, 14일이 쌓이면 견주기 시작해요.</p> : (
      <ul className="status-list">
        {behaviour.map((b) => {
          const [tone, state, note] = BEHAVIOUR[b.state](b)
          return <Row key={b.key} name={`${b.name} 어제 ${count(b.yesterday)}${b.unit}`} tone={tone} state={state}>{note}</Row>
        })}
      </ul>
    )}
    <p className="usage-help">평소의 절반보다 적으면 다음 날 아침 요약으로 알려요. 누가 왔는지는 보지 않고 횟수만 셉니다.</p>
  </Card>
)

export default function WatchCards({ data, isError, error, refetch }) {
  if (data) return <><Sources {...data} /><Jobs jobs={data.jobs} /><Behaviour behaviour={data.behaviour} /></>
  return (
    <Card title="매일 살펴보기" sub="식당 자료, 자동 작업, 손님 움직임" wide>
      {isError ? (
        <>
          <p className="usage-none">{error.message}</p>
          <div className="status-buttons"><Button variant="soft" onClick={() => refetch()}>다시 시도</Button></div>
        </>
      ) : <p className="usage-none">불러오는 중…</p>}
    </Card>
  )
}
