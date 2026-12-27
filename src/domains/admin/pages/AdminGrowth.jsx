// src/domains/admin/pages/AdminGrowth.jsx — 가입과 재방문
import InsightsPage from '../components/InsightsPage'
import { Card, Facts, prevLabelOf, Score, Steps } from '../components/UsageParts'
import { RankBars } from '../components/UsageCharts'
import { count, percent, REASON_NAMES } from '../lib/usageFormat'

/** 비회원으로 왔던 사람 중 가입한 비율. 가입한 사람은 회원으로 바뀌어 비회원 수에서 빠지므로 다시 더한다 */
const conversion = (period) => percent(period.signups, period.guests + period.signups)

function Growth({ data, days }) {
  const { now, prev } = data.periods
  const prevLabel = prevLabelOf(days)
  const reasons = (kind) => data.reasons.filter((r) => r.kind === kind)
    .map((r) => ({ key: r.key, name: REASON_NAMES[r.key] ?? r.key, count: r.count }))
  const prevKnown = prev.guests > 0 // 방문 기록이 없는 기간은 전환율을 셈할 수 없다

  return (
    <>
      <div className="usage-tiles usage-scores">
        <Score main icon="user-plus" label="새 가입" value={now.signups} unit="명" prev={prev.signups} prevLabel={prevLabel} />
        <Score icon="users" label="비회원 방문자" value={now.guests} unit="명" prev={prev.guests} prevLabel={prevLabel} />
        <Score icon="check" label="가입 전환율" value={conversion(now)} unit="%" text={now.guests > 0 ? undefined : '기록 없음'} points
          prev={now.guests > 0 && prevKnown ? conversion(prev) : null} prevLabel={prevLabel}
          note={now.guests > 0 ? '비회원 방문자 중 가입한 비율' : '방문 기록이 쌓이면 나와요'} />
        <Score icon="user" label="전체 회원" value={data.service.members} unit="명" note={`사장님 ${count(data.service.owners)}명`} />
      </div>
      {data.returning.map(({ window, people, returned }) => (
        <Card key={window} title={`${window}일 안에 다시 온 비율`} sub="처음 온 날과 다른 날에 또 온 사람">
          {people > 0 ? (
            <>
              <p className="usage-hero">{percent(returned, people)}%</p>
              <div className="usage-meter" role="img" aria-label={`다시 온 사람 ${percent(returned, people)}%`}><i style={{ width: `${percent(returned, people)}%` }} /></div>
              <p className="usage-split"><span>다시 온 사람 <b>{count(returned)}명</b></span><span>처음 온 사람 <b>{count(people)}명</b></span></p>
            </>
          ) : <p className="usage-none">처음 온 지 {window}일이 지난 사람이 생기면 나와요.</p>}
        </Card>
      ))}
      <Card title="가입까지의 흐름">
        <Steps rows={[['방문', now.visits, '회'], ['로그인 화면을 본 방문', now.login_visits, '회'], ['새 가입', now.signups, '명']]} />
      </Card>
      <Card title="무엇을 하려다 가입했나요" sub="가입을 마친 사람이 처음 누른 기능">
        <RankBars rows={reasons('signup')} unit="명" empty="아직 기록이 없어요." />
      </Card>
      <Card title="무엇을 하려다 로그인 화면에 왔나요" sub="가입하지 않고 나간 사람도 들어 있어요">
        <RankBars rows={reasons('login')} unit="회" empty="아직 기록이 없어요." />
      </Card>
      <Card title="읽는 법">
        <Facts rows={[
          ['방문자를 세는 기준', '기기', '휴대폰과 PC로 오면 두 명으로 셉니다'],
          ['가입한 기능', '하루 합계', '누가 가입했는지는 알 수 없습니다'],
        ]} />
      </Card>
    </>
  )
}

export default function AdminGrowth() {
  return <InsightsPage title="가입 · 재방문" needsUsage>{(data, days) => <Growth data={data} days={days} />}</InsightsPage>
}
