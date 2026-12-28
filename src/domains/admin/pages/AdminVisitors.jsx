// src/domains/admin/pages/AdminVisitors.jsx — 외국인 유입과 내국인 유입: 화면 언어로 나눈 방문이 어디서 와서 무엇을 했는지
import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { USAGE_START, usageStarted } from '@/core/config/env'
import EmptyState from '@/shared/ui/EmptyState'
import AdminPageHead from '../components/AdminPageHead'
import { Card, DataTable, Facts, prevLabelOf, RangePicker, Score, Steps } from '../components/UsageParts'
import { RankBars, TimeChart } from '../components/UsageCharts'
import { visitorsQuery } from '../api/admin.api'
import { ACTION_NAMES, count, dayLabel, dayShort, DEVICE_NAMES, duration, groupSources, LANG_NAMES, percent } from '../lib/usageFormat'
import './usage.css'

const FOREIGN = {
  name: '외국인', icon: 'globe', when: '손님이 한국어가 아닌 화면으로 앱을 열면 여기에 나타납니다.', link: '해외에 올리는 링크',
  foot: '한국어가 아닌 화면으로 본 방문을 외국인으로 셉니다. 국적은 묻지 않으므로 한국에 사는 외국인과 해외 교포도 들어 있을 수 있고, 한국어 화면으로 본 외국인은 빠집니다.',
}
const DOMESTIC = {
  name: '내국인', icon: 'users', when: '손님이 한국어 화면으로 앱을 열면 여기에 나타납니다.', link: '홍보 링크',
  foot: '한국어 화면으로 본 방문을 내국인으로 셉니다. 국적은 묻지 않으므로 한국어로 보는 외국인과 해외 교포도 들어 있을 수 있습니다.',
}

function Report({ data, days, group, korean }) {
  const { now, prev } = data
  const prevLabel = prevLabelOf(days)
  const placed = now.abroad + now.in_korea // 시간대를 알 수 있는 방문
  const share = (period) => percent(period.visits, period.known_visits)

  if (now.visits === 0) {
    return (
      <EmptyState
        title={data.since ? `이 기간에는 ${group.name} 방문이 없어요` : '아직 모인 기록이 없어요'}
        description={data.since ? '기간을 더 길게 골라 보세요.' : usageStarted() ? group.when : `${dayLabel(USAGE_START)}부터 기록을 시작합니다.`}
      />
    )
  }

  return (
    <>
      <div className="usage-tiles usage-scores">
        <Score main icon={group.icon} label={`${group.name} 방문자`} value={now.visitors} unit="명" prev={prev.visitors} prevLabel={prevLabel}
          note={`방문 ${count(now.visits)}회`} />
        <Score icon="chart" label={`${group.name} 비율`} value={share(now)} unit="%" points prev={prev.known_visits > 0 ? share(prev) : null} prevLabel={prevLabel} />
        <Score icon="map-pin" label="해외 비율" value={percent(now.abroad, placed)} unit="%" text={placed ? undefined : '기록 없음'}
          note={`해외 ${count(now.abroad)}회, 한국 ${count(now.in_korea)}회`} />
        <Score icon="history" label="사용 시간" text={duration(now.avg_seconds)} value={now.avg_seconds} prev={prev.avg_seconds} prevLabel={prevLabel} />
      </div>

      {days > 1 && (
        <Card title="날짜별 방문" wide>
          <TimeChart kind="line" format={count} label={`날짜별 ${group.name} 방문`}
            points={data.days.map((d) => ({ label: dayLabel(d.day), short: dayShort(d.day), value: d.visits }))} />
          <DataTable heads={['날짜', '방문']} rows={[...data.days].reverse().map((d) => [dayLabel(d.day), count(d.visits)])} />
        </Card>
      )}

      <div className="usage-col">
        {!korean && (
          <Card title="어느 언어로 봤나요">
            <RankBars total={now.visits} unit="회" rows={data.langs.map((l) => ({ key: l.key, name: LANG_NAMES[l.key] ?? l.key, count: l.count }))} />
            <DataTable heads={['언어', '방문', '해외에서', '사용 시간']}
              rows={data.langs.map((l) => [LANG_NAMES[l.key] ?? l.key, count(l.count), count(l.abroad), duration(l.avg_seconds)])} />
          </Card>
        )}
        <Card title="쓰는 기기">
          <RankBars total={now.visits} unit="회" rows={data.devices.map((d) => ({ key: d.key, name: DEVICE_NAMES[d.key] ?? d.key, count: d.count }))} />
        </Card>
      </div>
      <div className="usage-col">
        <Card title="어디서 왔나요" sub="방문이 시작된 곳">
          <RankBars rows={groupSources(data.sources).slice(0, 8)} total={now.visits} unit="회" />
          <p className="usage-help">{group.link} 끝에 <code>?utm_source=이름</code>을 붙이면 그 이름으로 따로 셉니다.</p>
        </Card>
        <Card title="식당에 가기까지" sub="방문마다 한 번씩만 셉니다">
          <Steps rows={[['방문', now.visits, '회'], ['식당 상세를 본 방문', now.detail_visits, '회'], ['길찾기 · 전화 · 예약을 누른 방문', now.action_visits, '회']]} />
          {data.actions.length > 0 && <Facts rows={data.actions.map((a) => [ACTION_NAMES[a.key] ?? a.key, `${count(a.count)}회`])} />}
        </Card>
        <Card title="회원이 되는 흐름">
          <Facts rows={[
            ['로그인 화면을 본 방문', `${count(now.login_visits)}회`],
            ['회원의 방문', `${count(now.member_visits)}회`, '가입한 뒤 다시 온 것도 들어 있습니다'],
          ]} />
        </Card>
      </div>
    </>
  )
}

export default function AdminVisitors({ korean = false }) {
  const group = korean ? DOMESTIC : FOREIGN
  const [days, setDays] = useState(7)
  const { data: result, isError, error, isFetching, isPlaceholderData, dataUpdatedAt, refetch } = useQuery({
    ...visitorsQuery(days, korean),
    placeholderData: keepPreviousData, // 기간을 바꿀 때 화면이 비었다 다시 차지 않게 한다
  })
  return (
    <>
      <AdminPageHead title={`${group.name} 유입`} updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        <div className="usage-bar-top"><RangePicker days={days} onChange={setDays} /></div>
        {isError && (!result || isPlaceholderData) ? (
          <EmptyState title={`${group.name} 유입을 불러오지 못했어요`} description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !result ? (
          <div className="ow-loading">불러오는 중…</div>
        ) : (
          <div className={`usage-body ${isPlaceholderData ? 'waiting' : ''}`} aria-busy={isPlaceholderData}>
            <Report data={result.data} days={result.days} group={group} korean={korean} />
          </div>
        )}
        <p className="usage-foot">
          {group.foot} 해외인지는 기기의 시간대가 한국 시간인지로만 어림하며, 어느 나라인지는 모으지 않습니다.
        </p>
      </main>
    </>
  )
}
