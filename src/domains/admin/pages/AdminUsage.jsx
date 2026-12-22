// src/domains/admin/pages/AdminUsage.jsx — 이용 분석: 방문자, 유입, 사용 시간
import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { USAGE_START, usageStarted } from '@/core/config/env'
import EmptyState from '@/shared/ui/EmptyState'
import AdminPageHead from '../components/AdminPageHead'
import { Card, Change, DataTable, prevLabelOf, RangePicker } from '../components/UsageParts'
import { RankBars, TimeChart } from '../components/UsageCharts'
import { AdminApi, insightsQuery } from '../api/admin.api'
import { count, dayLabel, dayShort, DEVICE_NAMES, duration, groupSources, percent, SCREEN_NAMES } from '../lib/usageFormat'
import './usage.css'

const METRICS = [['visitors', '방문자'], ['visits', '방문'], ['views', '화면 조회'], ['avg_seconds', '사용 시간']]

function Tile({ label, value, note, ...change }) {
  return (
    <div className="usage-tile">
      <h2>{label}</h2>
      <strong>{value}</strong>
      <Change {...change} />
      {note && <small>{note}</small>}
    </div>
  )
}

/* 지역별 관심. 어느 가게를 봤는지를 지역으로 묶은 값이라 손님의 위치가 아니다 */
function Regions({ days }) {
  const { data: result } = useQuery(insightsQuery(days))
  if (!result) return null
  return (
    <Card title="관심 있는 지역" sub="상세 화면을 연 식당의 지역 (손님의 위치가 아님)">
      <RankBars unit="회" empty="아직 가게를 본 기록이 없어요."
        rows={result.data.regions.map((r) => ({ key: r.key, name: r.key, count: r.count }))} />
    </Card>
  )
}

function Report({ data, days, prevLabel }) {
  const [metric, setMetric] = useState('visitors')
  const { now, prev } = data
  const isTime = metric === 'avg_seconds'
  const metricName = METRICS.find(([key]) => key === metric)[1]
  const hours = data.hours.map((value, h) => ({ label: `${h}시 ~ ${h + 1}시`, short: `${h}시`, value }))
  // 이전 기간에 방문이 없으면 비교하지 않는다
  const before = (value) => (prev.visits > 0 && value > 0 ? value : null)
  const shortRate = percent(now.short_visits, now.visits)

  if (now.visits === 0) {
    return (
      <EmptyState
        title={data.since ? '이 기간에는 방문이 없어요' : '아직 모인 기록이 없어요'}
        description={data.since ? '기간을 더 길게 골라 보세요.' : usageStarted() ? '손님이 앱을 열면 여기에 방문 수와 사용 시간이 나타납니다.' : `${dayLabel(USAGE_START)}부터 기록을 시작합니다. 그 전에는 손님에게 미리 알리기만 합니다.`}
      />
    )
  }

  return (
    <>
      <div className="usage-tiles">
        <Tile label="방문자" value={`${count(now.visitors)}명`} now={now.visitors} prev={before(prev.visitors)} prevLabel={prevLabel}
          note={`처음 온 사람 ${count(now.new_visitors)}명`} />
        <Tile label="방문" value={`${count(now.visits)}회`} now={now.visits} prev={before(prev.visits)} prevLabel={prevLabel}
          note={`회원 ${percent(now.member_visits, now.visits)}%, 비회원 ${100 - percent(now.member_visits, now.visits)}%`} />
        <Tile label="방문당 사용 시간" value={duration(now.avg_seconds)} now={now.avg_seconds} prev={before(prev.avg_seconds)} prevLabel={prevLabel}
          note="화면을 실제로 본 시간만" />
        <Tile label="화면 조회" value={`${count(now.views)}회`} now={now.views} prev={before(prev.views)} prevLabel={prevLabel}
          note={`방문당 ${(now.views / now.visits).toFixed(1)}개 화면`} />
        <Tile label="바로 나간 방문" value={`${shortRate}%`} now={shortRate} lowerIsBetter points prevLabel={prevLabel}
          prev={prev.visits > 0 ? percent(prev.short_visits, prev.visits) : null} note="한 화면만 10초 안에 보고 나감" />
        <Tile label="새 가입" value={`${count(now.signups)}명`} now={now.signups} prev={before(prev.signups)} prevLabel={prevLabel} />
      </div>

      {days > 1 && (
        <Card title="날짜별 추이" wide>
          <div className="usage-seg" role="group" aria-label="그래프로 볼 값">
            {METRICS.map(([key, name]) => (
              <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>{name}</button>
            ))}
          </div>
          <TimeChart kind="line" isTime={isTime} format={isTime ? duration : count} label={`날짜별 ${metricName}`}
            points={data.days.map((d) => ({ label: dayLabel(d.day), short: dayShort(d.day), value: Number(d[metric]) }))} />
          <DataTable heads={['날짜', ...METRICS.map(([, name]) => name)]}
            rows={[...data.days].reverse().map((d) => [dayLabel(d.day), count(d.visitors), count(d.visits), count(d.views), duration(d.avg_seconds)])} />
        </Card>
      )}

      <div className="usage-col">
        <Card title="어디서 왔나요" sub="방문이 시작된 곳">
          <RankBars rows={groupSources(data.sources).slice(0, 8)} total={now.visits} unit="회" />
          <p className="usage-help">홍보 링크 끝에 <code>?utm_source=이름</code>을 붙이면 그 이름으로 따로 셉니다.</p>
        </Card>
        <Regions days={days} />
        <Card title="쓰는 기기">
          <RankBars total={now.visits} unit="회" rows={data.devices.map((d) => ({ key: d.key, name: DEVICE_NAMES[d.key] ?? d.key, count: d.count }))} />
        </Card>
      </div>
      <div className="usage-col">
        <Card title="많이 본 화면" sub="조회 수와 한 번 볼 때 머문 시간">
          <RankBars unit="회" empty="아직 기록이 없어요."
            rows={data.screens.map((s) => ({ key: s.key, name: SCREEN_NAMES[s.key] ?? s.key, count: s.count, note: `평균 ${duration(s.avg_seconds)}` }))} />
        </Card>
        <Card title="많이 본 가게" sub="상세 화면을 연 횟수">
          <RankBars unit="회" empty="아직 가게를 본 기록이 없어요."
            rows={data.stores.map((s) => ({ key: s.id, name: s.name, count: s.count }))} />
        </Card>
      </div>
      <Card title="많이 쓰는 시간대" sub="방문이 시작된 시각 (한국 시간)" wide>
        <TimeChart kind="bar" format={count} label="시간대별 방문" points={hours} />
        <DataTable heads={['시간', '방문']} rows={hours.map((h) => [h.label, count(h.value)])} />
      </Card>
    </>
  )
}

export default function AdminUsage() {
  const [days, setDays] = useState(7)
  const { data, isError, error, isFetching, isPlaceholderData, dataUpdatedAt, refetch } = useQuery({
    queryKey: ['admin', 'usage', days],
    queryFn: () => AdminApi.getUsage(days),
    staleTime: 60_000,
    placeholderData: keepPreviousData, // 기간을 바꿀 때 화면이 비었다 다시 차지 않게 한다
  })
  // 새 기간을 받는 동안은 지금 보이는 숫자의 기간으로 적는다
  const [shownDays, setShownDays] = useState(days)
  if (data && !isPlaceholderData && shownDays !== days) setShownDays(days)

  return (
    <>
      <AdminPageHead title="이용 분석" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        <div className="usage-bar-top">
          <RangePicker days={days} onChange={setDays} />
          {data && <p className="usage-online"><i aria-hidden="true" />지금 {count(data.online)}명 이용 중</p>}
        </div>

        {isError && (!data || isPlaceholderData) ? (
          <EmptyState title="이용 분석을 불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !data ? (
          <div className="ow-loading">불러오는 중…</div>
        ) : (
          <div className={`usage-body ${isPlaceholderData ? 'waiting' : ''}`} aria-busy={isPlaceholderData}>
            <Report data={data} days={shownDays} prevLabel={prevLabelOf(shownDays)} />
          </div>
        )}

        <p className="usage-foot">
          관리자의 이용은 세지 않습니다. 기록은 6개월 동안 보관하며 이름, 이메일, 건강 정보, 위치는 들어 있지 않습니다.
          {data?.since && ` ${new Date(data.since).toLocaleDateString('ko-KR')}부터 모았습니다.`}
        </p>
      </main>
    </>
  )
}
