// src/domains/admin/pages/AdminStatus.jsx — 모니터링: 지금 서비스가 정상인지, 어떤 오류가 나는지
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { USAGE_START, usageStarted } from '@/core/config/env'
import { useAuth } from '@/domains/auth'
import { usePush } from '@/shared/hooks/usePush'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import AdminPageHead from '../components/AdminPageHead'
import WatchCards, { watchProblems } from '../components/WatchCards'
import Tone, { TONES } from '../components/Tone'
import { Card, DataTable } from '../components/UsageParts'
import { TimeChart } from '../components/UsageCharts'
import { AdminApi, statusQuery, watchQuery } from '../api/admin.api'
import {
  count, dayLabel, dayShort, INCIDENT_NAMES, megabytes, percent, PROBLEM_KINDS, SCREEN_NAMES, TARGET_NAMES, timeLabel, waited,
} from '../lib/usageFormat'
import { DB_LIMIT, FILE_LIMIT } from '../lib/risks'
import './usage.css'
import './status.css'

const STALE_MS = 20 * 60_000 // 5분마다 하는 점검이 이만큼 없으면 멈춘 것으로 본다
const NOTICE_ONLY = ['chat_limit', 'storage'] // 서비스는 되지만 미리 살펴볼 것

const SCREENS = { ...SCREEN_NAMES, admin: '관리자', etc: '기타' }
const isStale = (checkedAt) => Date.now() - Date.parse(checkedAt) > STALE_MS

function summary({ checked_at: checkedAt, incidents }, watched) {
  if (!checkedAt) return ['none', '아직 점검한 기록이 없어요', '5분 안에 첫 점검 결과가 나와요.']
  if (isStale(checkedAt)) {
    return ['bad', '자동 점검이 멈췄어요', `마지막 점검은 ${timeLabel(checkedAt)}이에요.`]
  }
  const open = incidents.filter((i) => !i.ended_at)
  const last = `마지막 점검 ${timeLabel(checkedAt)}`
  if (!open.length && watched) return ['warn', `서비스는 정상이고, 살펴볼 것이 ${watched}가지 있어요`, last]
  if (!open.length) return ['good', '모두 정상이에요', last]
  const tone = open.every((i) => NOTICE_ONLY.includes(i.kind)) ? 'warn' : 'bad'
  return [tone, open.map((i) => INCIDENT_NAMES[i.kind]).join(', '), last]
}

function Targets({ targets, incidents, stale }) {
  return (
    <div className="usage-tiles usage-scores">
      {Object.entries(TARGET_NAMES).map(([key, name]) => {
        const t = targets[key]
        const open = incidents.some((i) => !i.ended_at && (i.kind === key || (key === 'chat' && i.kind === 'chat_failed')))
        // 막 실패했거나 막 돌아온 것은 다음 점검까지 지켜본다
        const tone = !t || stale ? 'none' : t.ok && !open ? 'good' : t.ok || !open ? 'warn' : 'bad'
        return (
          <div className="usage-tile" key={key}>
            <h2>{name}</h2>
            <p className="status-line"><Tone tone={tone}>{tone === 'warn' ? '지켜보는 중' : t && stale ? '확인 안 됨' : undefined}</Tone></p>
            <small>{t ? `응답 ${count(t.ms)}ms` : '점검 기록 없음'}</small>
            {t?.usual_ms != null && <small>24시간 평균 {count(t.usual_ms)}ms</small>}
            {t && <small>24시간 정상 비율 {t.passed === t.checks ? 100 : Math.min(99.9, Math.floor((t.passed / t.checks) * 1000) / 10)}%</small>}
          </div>
        )
      })}
    </div>
  )
}

function Slots({ slots }) {
  const failed = slots.filter((s) => s.failed?.length)
  return (
    <Card title="최근 24시간" sub="한 칸은 30분입니다" wide>
      <div className="status-slots" role="img" aria-label={failed.length ? `점검에 실패한 구간 ${failed.length}칸` : '점검에 실패한 구간 없음'}>
        {slots.map((s) => (
          <i key={s.at} className={!s.checks ? 'none' : s.failed?.length ? 'bad' : 'good'}
            title={`${timeLabel(s.at)} ${!s.checks ? '점검 없음' : s.failed?.length ? `실패: ${s.failed.map((f) => TARGET_NAMES[f]).join(', ')}` : '정상'}`} />
        ))}
      </div>
      <p className="usage-split"><span>24시간 전</span><span>지금</span></p>
      <p className="status-legend"><span><i className="good" />정상</span><span><i className="bad" />실패 있음</span><span><i className="none" />점검 없음</span></p>
      {failed.length > 0 && (
        <DataTable heads={['시각', '실패한 것']} rows={[...failed].reverse().map((s) => [timeLabel(s.at), s.failed.map((f) => TARGET_NAMES[f]).join(', ')])} />
      )}
    </Card>
  )
}

function Alerts({ devices, onChanged }) {
  const { user } = useAuth()
  const toast = useToast()
  const push = usePush()
  const [sending, setSending] = useState(false)
  const toggle = async () => { await push.toggle(); onChanged() }
  const test = async () => {
    setSending(true)
    try {
      const { sent, slack } = await AdminApi.sendTestPush(user.id)
      if (slack === 'failed') toast.error(`슬랙으로 보내지 못했습니다. 웹훅 주소를 확인해 주세요.${sent > 0 ? ` 기기 ${sent}대로는 보냈습니다.` : ''}`)
      else if (slack === 'ok') toast.success(sent > 0 ? `시험 알림을 기기 ${sent}대와 슬랙으로 보냈습니다.` : '시험 알림을 슬랙으로 보냈습니다.')
      else if (sent > 0) toast.success(`시험 알림을 기기 ${sent}대로 보냈습니다.`)
      else toast.error('알림을 받은 곳이 없습니다. 이 기기에서 알림을 켜 주세요.')
    } catch (e) {
      toast.error(e.message)
    } finally {
      setSending(false)
    }
  }
  return (
    <Card title="문제가 생기면 알림" sub="서비스가 멈추거나 앱 오류가 갑자기 늘면 휴대폰을 울려요">
      <p className="status-line">
        {devices > 0 ? <Tone tone="good">관리자 기기 {devices}대가 알림을 받아요</Tone> : <Tone tone="warn">알림을 받는 기기가 없어요</Tone>}
      </p>
      <div className="status-buttons">
        <Button variant={push.on ? 'soft' : 'primary'} onClick={toggle} disabled={push.busy}>
          <Icon name="bell" size={20} />{push.on ? '이 기기 알림 끄기' : '이 기기에서 알림 받기'}
        </Button>
        <Button variant="soft" onClick={test} disabled={sending}>{sending ? '보내는 중…' : '시험 알림 보내기'}</Button>
      </div>
      <p className="usage-help">아이폰은 앱을 홈 화면에 추가한 뒤 그 앱에서 켜야 알림이 옵니다. 슬랙을 연결했다면 시험 알림과 아침 요약 예시가 슬랙으로도 갑니다. AI 채팅이나 저장 공간처럼 급하지 않은 문제는 울리지 않고 알림 목록과 슬랙에 글만 남깁니다.</p>
    </Card>
  )
}

const Incidents = ({ incidents }) => (
  <Card title="문제 기록" sub="최근 30일">
    {incidents.length ? (
      <ul className="status-list">
        {incidents.map((i) => (
          <li key={`${i.kind}${i.started_at}`}>
            <div><strong>{INCIDENT_NAMES[i.kind] ?? i.kind}</strong>{i.ended_at ? <Tone tone="good">해결됨</Tone> : <Tone tone={NOTICE_ONLY.includes(i.kind) ? 'warn' : 'bad'}>진행 중</Tone>}</div>
            <small>{i.kind === 'restart'
              ? `${timeLabel(i.started_at)}에 다시 켜졌어요. 그때 1~2분쯤 끊겼을 수 있어요.`
              : `${timeLabel(i.started_at)}부터 ${waited((Date.parse(i.ended_at ?? new Date()) - Date.parse(i.started_at)) / 1000)}${i.ended_at ? ' 동안' : '째'}`}</small>
          </li>
        ))}
      </ul>
    ) : <p className="usage-none">최근 30일 동안 문제가 없었어요.</p>}
  </Card>
)

const Waiting = () => <p className="usage-none">{dayLabel(USAGE_START)}부터 모읍니다.</p>

function Problems({ problems, days }) {
  return (
    <Card title="앱 오류" sub="손님 화면에서 난 오류, 최근 7일" wide>
      {!problems.length ? (usageStarted() ? <p className="usage-none">최근 7일 동안 오류가 없었어요.</p> : <Waiting />) : (
        <>
          <TimeChart kind="bar" format={count} label="날짜별 앱 오류" points={days.map((d) => ({ label: dayLabel(d.day), short: dayShort(d.day), value: d.uses }))} />
          <ul className="status-list">
            {problems.map((p) => (
              <li key={p.kind + p.message}>
                <div><span className="status-kind">{PROBLEM_KINDS[p.kind]}</span><strong>{count(p.uses)}회</strong></div>
                <code>{p.message}</code>
                <small>{p.screens.map((s) => SCREENS[s]).join(', ')} · 마지막 {timeLabel(p.last_at)}{p.place && ` · ${p.place}`} · 버전 {p.release}</small>
              </li>
            ))}
          </ul>
          <p className="usage-help">한 번 여는 동안 같은 오류는 한 번만 셉니다. 누구에게 났는지는 남기지 않습니다.</p>
        </>
      )}
    </Card>
  )
}

const SPEEDS = [[1, '1초 안'], [2, '1~1.8초'], [3, '1.8~3초'], [4, '3초 넘게']]
function Speed({ speed }) {
  const total = SPEEDS.reduce((sum, [b]) => sum + (speed[b] ?? 0), 0)
  return (
    <Card title="첫 화면이 보이는 속도" sub="1.8초 안에 보인 비율, 최근 7일">
      {!total ? (usageStarted() ? <p className="usage-none">아직 기록이 없어요.</p> : <Waiting />) : (
        <>
          <p className="usage-hero">{percent((speed[1] ?? 0) + (speed[2] ?? 0), total)}%</p>
          <ol className="usage-rank">
            {SPEEDS.map(([bucket, name]) => (
              <li key={bucket}>
                <div><span>{name}</span><strong>{percent(speed[bucket] ?? 0, total)}%</strong></div>
                {speed[bucket] > 0 && <i style={{ width: `${Math.max(1, (speed[bucket] / total) * 100)}%` }} aria-hidden="true" />}
              </li>
            ))}
          </ol>
        </>
      )}
    </Card>
  )
}

function Limits({ sample }) {
  const rows = sample && [
    ['DB 저장 공간', sample.db_bytes, DB_LIMIT, megabytes],
    ['올린 파일', sample.file_bytes, FILE_LIMIT, megabytes],
    ...(sample.chat_limit ? [['오늘 AI 채팅', sample.chat_used, sample.chat_limit, (n) => `${count(n)}개`]] : []),
  ]
  return (
    <Card title="사용량" sub="한도의 80%를 넘으면 알려드려요">
      {!rows ? <p className="usage-none">첫 점검이 끝나면 나와요.</p> : (
        <ol className="usage-rank">
          {rows.map(([name, used, limit, show]) => (
            <li key={name}>
              <div><span>{name}</span><strong>{percent(used, limit)}%</strong></div>
              <div className={`usage-meter ${used >= limit * 0.8 ? 'high' : ''}`} aria-hidden="true"><i style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} /></div>
              <small>{show(limit)} 가운데 {show(used)}</small>
            </li>
          ))}
        </ol>
      )}
      <p className="usage-help">저장 공간 한도는 Supabase 무료 요금제 기준입니다.</p>
    </Card>
  )
}

export default function AdminStatus() {
  const { data, isError, error, isFetching, dataUpdatedAt, refetch } = useQuery(statusQuery)
  const watch = useQuery(watchQuery)
  const [tone, title, note] = data ? summary(data, watchProblems(watch.data)) : []
  return (
    <>
      <AdminPageHead title="모니터링" updatedAt={dataUpdatedAt} onRefresh={() => { refetch(); watch.refetch() }} refreshing={isFetching || watch.isFetching} />
      <main className="usage">
        {isError && !data ? (
          <EmptyState title="모니터링 정보를 불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !data ? (
          <div className="ow-loading">불러오는 중…</div>
        ) : (
          <div className="usage-body">
            <section className={`status-now ${tone}`} role="status">
              <Icon name={TONES[tone][0]} size={28} />
              <div><h2>{title}</h2><p>{note}</p></div>
            </section>
            <Targets targets={data.targets} incidents={data.incidents} stale={isStale(data.checked_at)} />
            <Slots slots={data.slots} />
            <WatchCards {...watch} />
            <Alerts devices={data.devices} onChanged={refetch} />
            <Incidents incidents={data.incidents} />
            <Problems problems={data.problems} days={data.error_days} />
            <Speed speed={data.speed} />
            <Limits sample={data.sample} />
          </div>
        )}
      </main>
    </>
  )
}
