// src/domains/admin/pages/AdminChat.jsx — AI 채팅 이용량. 질문 내용은 저장하지 않아 볼 수 없다
import InsightsPage from '../components/InsightsPage'
import { Card, DataTable, Score } from '../components/UsageParts'
import { TimeChart } from '../components/UsageCharts'
import { count, dayLabel, dayShort, percent } from '../lib/usageFormat'

function Chat({ data }) {
  const { days, daily_limit: limit, consents } = data.chat
  const used = days.reduce((sum, d) => sum + d.used, 0)
  const failed = days.reduce((sum, d) => sum + d.failed, 0)
  const today = days[days.length - 1].used
  const rate = percent(today, limit)
  return (
    <>
      <div className="usage-tiles usage-scores">
        <Score main icon="message" label="질문" value={used} unit="개" />
        <Score icon="close" label="답변 실패율" value={percent(failed, used)} unit="%" note={`답하지 못한 질문 ${count(failed)}개`} />
        <Score icon="chart" label="오늘 질문" value={today} unit="개" />
        <Score icon="users" label="AI 이용에 동의한 회원" value={consents} unit="명" />
      </div>
      <Card title="오늘 전체 한도" sub="매일 오전 9시에 다시 채워집니다" wide>
        {limit ? (
          <>
            <p className="usage-hero">{rate}%</p>
            <div className={`usage-meter ${rate >= 80 ? 'high' : ''}`} role="img" aria-label={`오늘 한도의 ${rate}%를 씀`}><i style={{ width: `${Math.min(100, rate)}%` }} /></div>
            <p className="usage-split"><span>쓴 질문 <b>{count(today)}개</b></span><span>하루 한도 <b>{count(limit)}개</b></span></p>
            {rate >= 80 && <p className="usage-help">한도를 다 쓰면 다음 날 오전 9시까지 채팅이 쉰다고 안내합니다.</p>}
          </>
        ) : <p className="usage-none">다음 질문이 들어오면 한도가 나와요.</p>}
      </Card>
      {days.length > 1 && (
        <Card title="날짜별 질문" sub="하루는 오전 9시부터 다음 날 오전 9시까지입니다" wide>
          <TimeChart kind="bar" format={count} label="날짜별 질문" points={days.map((d) => ({ label: dayLabel(d.day), short: dayShort(d.day), value: d.used }))} />
          <DataTable heads={['날짜', '질문', '답변 실패']} rows={[...days].reverse().map((d) => [dayLabel(d.day), count(d.used), count(d.failed)])} />
        </Card>
      )}
    </>
  )
}

export default function AdminChat() {
  return <InsightsPage title="AI 채팅 이용">{(data) => <Chat data={data} />}</InsightsPage>
}
