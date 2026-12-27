// src/domains/admin/pages/AdminOverview.jsx — 전체 성과: 손님이 식당까지 가는지 한눈에
import InsightsPage from '../components/InsightsPage'
import RiskBanner from '../components/RiskBanner'
import { Card, Facts, More, prevLabelOf, Score, Steps } from '../components/UsageParts'
import { Donut } from '../components/UsageCharts'
import { ACTION_NAMES, count, groupSources, percent, topWithRest } from '../lib/usageFormat'

/* 아직 우리 앱에 없는 값. external_daily에 숫자가 들어오면 자동으로 바뀐다 */
const EXTERNAL = [
  ['inquiry_done', '문의 완료', '건', '첫 문의가 들어오면 나와요'],
  ['inquiry_open', '문의 화면 열기', '회', '문의 화면의 방문 기록을 더하면 연결돼요'],
  ['meta_spend', 'Meta 광고비', '원', 'Meta 광고 계정을 이으면 연결돼요'],
]

function Overview({ data, days }) {
  const { now, prev } = data.periods
  const prevLabel = prevLabelOf(days)
  const engaged = now.visits - now.short_visits
  const rate = percent(engaged, now.visits)
  const share = (value) => (now.visits > 0 ? `방문의 ${percent(value, now.visits)}%` : undefined)

  return (
    <>
      <RiskBanner />
      <div className="usage-tiles usage-scores">
        <Score main icon="navigation" label="식당에 가려고 누른 방문" value={now.action_visits} unit="회" prev={prev.action_visits} prevLabel={prevLabel} note={share(now.action_visits)} />
        <Score icon="users" label="방문" value={now.visits} unit="회" prev={prev.visits} prevLabel={prevLabel} note={`방문자 ${count(now.visitors)}명`} />
        <Score icon="map-pin" label="가게를 본 방문" value={now.detail_visits} unit="회" prev={prev.detail_visits} prevLabel={prevLabel} note={share(now.detail_visits)} />
        <Score icon="user-plus" label="새 가입" value={now.signups} unit="명" prev={prev.signups} prevLabel={prevLabel} note={`전체 회원 ${count(data.service.members)}명`} />
      </div>

      <Card title="식당까지 가는 흐름" sub="어느 단계에서 많이 줄어드는지 보세요">
        <Steps rows={[
          ['방문', now.visits, '회'],
          ['가게 상세를 본 방문', now.detail_visits, '회'],
          ['길찾기 · 전화 등을 누른 방문', now.action_visits, '회'],
        ]} />
        {data.actions.length > 0 && (
          <p className="usage-help">누른 것: {data.actions.map((a) => `${ACTION_NAMES[a.key] ?? a.key} ${count(a.count)}회`).join(', ')}</p>
        )}
      </Card>
      <Card title="유입 경로" sub="방문이 시작된 곳" action={<More to="/admin/usage">자세히</More>}>
        {now.visits > 0
          ? <Donut rows={topWithRest(groupSources(data.sources), 4)} label="전체 방문" unit="회" />
          : <p className="usage-none">이 기간에는 방문 기록이 없어요.</p>}
      </Card>
      <Card title="방문 참여도" sub="10초 넘게 쓰거나 두 화면 이상 본 방문">
        {now.visits > 0 ? (
          <>
            <p className="usage-hero">{rate}%</p>
            <div className="usage-meter" role="img" aria-label={`참여한 방문 ${rate}%`}><i style={{ width: `${rate}%` }} /></div>
            <p className="usage-split"><span>참여한 방문 <b>{count(engaged)}회</b></span><span>그 외 방문 <b>{count(now.short_visits)}회</b></span></p>
          </>
        ) : <p className="usage-none">이 기간에는 방문 기록이 없어요.</p>}
      </Card>
      <Card title="문의와 광고" sub="앞으로 연결할 성과">
        <Facts rows={EXTERNAL.map(([key, name, unit, how]) => {
          const value = data.external[key]
          return [name, value ? `${count(value.now)}${unit}` : <span className="usage-off" key={key}>연결 전</span>, value ? null : how]
        })} />
      </Card>
    </>
  )
}

export default function AdminOverview() {
  return <InsightsPage title="전체 성과" needsUsage>{(data, days) => <Overview data={data} days={days} />}</InsightsPage>
}
