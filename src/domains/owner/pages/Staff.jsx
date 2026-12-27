// 직원 현황, 직원 적기, 한 사람의 근무와 급여. 주민번호, 계좌, 전화번호, 서류 사진은 받지 않는다
import { useState } from 'react'
import { Card, Score } from '@/domains/admin/components/UsageParts'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { addDays, dayText, dayWithYear, todayKst } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import { TeamApi } from '../api/team.api'
import { useTeamSave } from '../hooks/useTeam'
import { won } from '../lib/supply'
import { healthSoon, hoursText, longWeek, minWage, shiftMonth, staffMonth, workedMinutes } from '../lib/team'
import './owner.css'
import './supply.css'
import './desk.css'
import './team.css'

const digits = (text) => text.replace(/\D/g, '').slice(0, 8)
const comma = (text) => (text ? Number(text).toLocaleString('ko-KR') : '')

export default function StaffBoard({ team, onNew, onOpen }) {
  const today = todayKst()
  const month = today.slice(0, 7)
  const working = team.staff.filter((p) => !p.leftOn)
  const rows = team.staff.map((p) => ({ person: p, ...staffMonth(p, team.shifts, team.pays, month) }))
  const total = (of) => rows.reduce((sum, r) => sum + of(r), 0)
  const minutes = total((r) => r.minutes)
  const health = healthSoon(team.staff, today)
  const noContract = working.filter((p) => !p.contract)
  return (
    <OwnerPage title="직원 현황" sub={`${Number(month.slice(5))}월`} action={<Button size="sm" onClick={onNew}><Icon name="plus" size={18} />직원 더하기</Button>}>
      {team.staff.length === 0 ? (
        <section className="card desk-card">
          <h2>직원을 더해 보세요</h2>
          <p className="field-hint">일한 시간을 적으면 이번 달 급여가 얼마쯤인지 셈해 드려요. 사장님만 볼 수 있어요.</p>
          <Button onClick={onNew}>직원 더하기</Button>
        </section>
      ) : (
        <>
          <div className="usage-tiles usage-scores">
            <Score main icon="users" label="일하는 직원" value={working.length} unit="명" note={health.length ? `건강진단 챙길 사람 ${health.length}명` : noContract.length ? `근로계약서 확인 ${noContract.length}명` : '챙길 것이 없어요'} />
            <Score icon="history" label="이번 달 일한 시간" text={hoursText(minutes)} note={`${total((r) => r.shifts.length)}번 적었어요`} />
            <Score icon="tag" label="이번 달 급여 셈" text={won(total((r) => r.estimate))} note="주휴·가산 수당, 세금 빼고" />
            <Score icon="check" label="지급했다고 적은 돈" text={won(total((r) => r.paid))} note="이번 달 몫" />
          </div>
          <ul className="sup-rows">
            {rows.map(({ person, minutes: min, estimate, paid }) => (
              <li key={person.id}>
                <button type="button" className="sup-row" onClick={() => onOpen(person.id)}>
                  <span>
                    <strong>{person.name}</strong> <small>{person.role}</small>
                    <em>{person.leftOn ? `${dayWithYear(person.leftOn)}에 그만뒀어요` : `${hoursText(min)}, ${won(estimate)}${paid ? ` 중 ${won(paid)} 지급` : ''}`}</em>
                    {!person.leftOn && !person.contract && <i className="sup-tag warn">근로계약서 확인</i>}
                    {health.includes(person) && <i className="sup-tag up">건강진단 {dayText(person.healthDue)}까지</i>}
                  </span>
                  <Icon name="chevron-right" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="field-hint">직원의 정보를 적기 전에 직원에게 알려 주세요. 주민번호, 계좌, 전화번호는 적지 않아요.</p>
    </OwnerPage>
  )
}

const BLANK = { name: '', role: '', payType: 'hour', pay: '', start: '', end: '', rest: 0, contract: false, healthDue: '', leftOn: '' }

export function StaffForm({ store, person, onBack, onSaved }) {
  const confirm = useConfirm()
  const { busy, save } = useTeamSave(store.id)
  const today = todayKst()
  const [form, setForm] = useState(() => person
    ? { ...BLANK, ...Object.fromEntries(Object.entries(person).map(([k, v]) => [k, v ?? BLANK[k] ?? ''])), pay: String(person.pay) }
    : { ...BLANK, id: newId() })
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const year = Number(today.slice(0, 4))
  const hourly = form.payType === 'hour'
  const under = hourly && form.pay && Number(form.pay) < minWage(year)
  const underNext = hourly && form.pay && !under && Number(form.pay) < minWage(year + 1)
  const submit = async (e) => {
    e.preventDefault()
    const data = { ...form, name: form.name.trim(), role: form.role.trim(), pay: Number(form.pay), rest: Number(form.rest) || 0 }
    if (await save(() => TeamApi.saveStaff(store.id, data), '직원을 저장했어요.')) onSaved()
  }
  const remove = async () => {
    const ok = await confirm(`‘${person.name}’의 근무와 급여 기록까지 모두 지울까요?\n\n임금을 준 기록은 법에서 3년 동안 보관하게 해요. 그만둔 직원은 지우지 말고 ‘그만둔 날’을 적어 주세요.`, { danger: true, confirmLabel: '지우기' })
    if (ok && await save(() => TeamApi.removeStaff(person.id), '지웠어요.')) onSaved(true)
  }
  return (
    <OwnerPage title={person ? '직원 고치기' : '직원 더하기'} onBack={onBack}>
      <form className="card desk-card" onSubmit={submit}>
        <label><span className="label">이름 또는 부르는 이름</span>
          <input className="input" value={form.name} maxLength={20} autoComplete="off" placeholder="예) 민지" onChange={(e) => set({ name: e.target.value })} /></label>
        <label><span className="label">하는 일 (선택)</span>
          <input className="input" value={form.role} maxLength={20} placeholder="예) 홀, 주방" onChange={(e) => set({ role: e.target.value })} /></label>
        <div className="desk-chips" role="group" aria-label="급여 방식">
          {[['hour', '시급'], ['month', '월급']].map(([key, name]) => (
            <button key={key} type="button" className={`chip desk-chip ${form.payType === key ? 'on' : ''}`} aria-pressed={form.payType === key} onClick={() => set({ payType: key })}>{name}</button>
          ))}
        </div>
        <label><span className="label">{hourly ? '한 시간에 주는 돈(원)' : '한 달에 주는 돈(원)'}</span>
          <input className="input" inputMode="numeric" value={comma(form.pay)} placeholder={hourly ? comma(String(minWage(year))) : '예) 2,300,000'} onChange={(e) => set({ pay: digits(e.target.value) })} /></label>
        {under && <p className="field-error" role="alert">{year}년 최저임금 {won(minWage(year))}보다 적어요.</p>}
        {underNext && <p className="field-hint">{year + 1}년 1월부터 최저임금이 {won(minWage(year + 1))}이에요.</p>}
        <p className="field-label-like">보통 일하는 시간 (선택, 근무를 적을 때 미리 채워요)</p>
        <div className="sup-add-row">
          <label><span className="label">시작</span><input type="time" className="input" value={form.start} onChange={(e) => set({ start: e.target.value })} /></label>
          <label><span className="label">끝</span><input type="time" className="input" value={form.end} onChange={(e) => set({ end: e.target.value })} /></label>
          <label><span className="label">쉬는 분</span><input className="input" inputMode="numeric" value={form.rest || ''} placeholder="0" onChange={(e) => set({ rest: digits(e.target.value).slice(0, 3) })} /></label>
        </div>
        <label className="team-check"><input type="checkbox" checked={form.contract} onChange={(e) => set({ contract: e.target.checked })} />근로계약서를 썼어요</label>
        <label><span className="label">건강진단(보건증) 다시 받을 날 (선택)</span>
          <input type="date" className="input" value={form.healthDue} onChange={(e) => set({ healthDue: e.target.value })} /></label>
        {person && (
          <label><span className="label">그만둔 날 (그만뒀을 때만)</span>
            <input type="date" className="input" value={form.leftOn} max={addDays(today, 60)} onChange={(e) => set({ leftOn: e.target.value })} /></label>
        )}
        <Button type="submit" size="lg" block disabled={busy || !form.name.trim() || !form.pay}>{busy ? '저장 중…' : '저장하기'}</Button>
      </form>
      {person && <Button variant="danger-ghost" block disabled={busy} onClick={remove}><Icon name="trash" />직원과 기록 지우기</Button>}
    </OwnerPage>
  )
}

export function Staffer({ store, person, team, onBack, onEdit }) {
  const confirm = useConfirm()
  const { busy, save } = useTeamSave(store.id)
  const today = todayKst()
  const [month, setMonth] = useState(today.slice(0, 7))
  const info = staffMonth(person, team.shifts, team.pays, month)
  const pays = team.pays.filter((p) => p.staff === person.id && p.month === month)
  const blankShift = () => ({ id: newId(), day: today, start: person.start ?? '', end: person.end ?? '', rest: person.rest || '' })
  const [shift, setShift] = useState(blankShift)
  const [pay, setPay] = useState(null)
  const set = (patch) => setShift((s) => ({ ...s, ...patch }))
  const amount = pay?.amount ?? String(Math.max(0, info.estimate - info.paid) || '')
  const paidOn = pay?.paidOn ?? today

  const addShift = async (e) => {
    e.preventDefault()
    if (await save(() => TeamApi.saveShift({ ...shift, staff: person.id, rest: Number(shift.rest) || 0 }), '근무를 적었어요.')) {
      setMonth(shift.day.slice(0, 7))
      setShift(blankShift())
    }
  }
  const addPay = async (e) => {
    e.preventDefault()
    if (await save(() => TeamApi.savePay({ id: pay?.id ?? newId(), staff: person.id, month, amount: Number(amount), paidOn }), '지급을 적었어요.')) setPay(null)
  }
  const removing = async (question, work) => {
    if (await confirm(question, { danger: true, confirmLabel: '지우기' })) await save(work, '지웠어요.')
  }
  return (
    <OwnerPage title={person.name} sub={[person.role, `${person.payType === 'hour' ? '시급' : '월급'} ${won(person.pay)}`].filter(Boolean).join(', ')} onBack={onBack}
      action={<Button size="sm" onClick={onEdit}>고치기</Button>}>
      <div className="team-month" role="group" aria-label="달 고르기">
        <button type="button" onClick={() => { setMonth(shiftMonth(month, -1)); setPay(null) }} aria-label="이전 달">‹</button>
        <strong>{dayWithYear(month)}</strong>
        <button type="button" onClick={() => { setMonth(shiftMonth(month, 1)); setPay(null) }} disabled={month >= today.slice(0, 7)} aria-label="다음 달">›</button>
      </div>
      <div className="usage-tiles usage-scores">
        <Score main icon="history" label="일한 시간" text={hoursText(info.minutes)} note={`${info.days}일 일했어요`} />
        <Score icon="tag" label="급여 셈" text={won(info.estimate)} note="주휴·가산 수당, 세금 빼고" />
        <Score icon="check" label="지급" text={won(info.paid)} note={info.estimate > info.paid ? `${won(info.estimate - info.paid)} 남음` : '남은 것 없음'} />
      </div>
      {person.payType === 'hour' && longWeek(info.shifts) && (
        <p className="ow-banner ow-banner-warn team-note">일주일에 15시간 이상 일한 주가 있어요. 약속한 날에 다 나왔다면 주휴수당을 더 줘야 할 수 있어요.</p>
      )}
      <Card title="근무 적기">
        <form className="team-form" onSubmit={addShift}>
          <label><span className="label">일한 날</span><input type="date" className="input" value={shift.day} max={today} onChange={(e) => set({ day: e.target.value })} /></label>
          <div className="sup-add-row">
            <label><span className="label">시작</span><input type="time" className="input" value={shift.start} onChange={(e) => set({ start: e.target.value })} /></label>
            <label><span className="label">끝</span><input type="time" className="input" value={shift.end} onChange={(e) => set({ end: e.target.value })} /></label>
            <label><span className="label">쉰 분</span><input className="input" inputMode="numeric" value={shift.rest} placeholder="0" onChange={(e) => set({ rest: digits(e.target.value).slice(0, 3) })} /></label>
          </div>
          <Button type="submit" block disabled={busy || !shift.day || !shift.start || !shift.end}>근무 더하기</Button>
        </form>
        {info.shifts.length > 0 && (
          <ul className="team-list">
            {info.shifts.map((s) => (
              <li key={s.id}>
                <span><strong>{dayText(s.day, { month: 'long', day: 'numeric', weekday: 'short' })}</strong><small>{s.start} ~ {s.end}{s.rest ? `, ${s.rest}분 쉼` : ''}</small></span>
                <b>{hoursText(workedMinutes(s))}</b>
                <button type="button" aria-label={`${dayText(s.day)} 근무 지우기`} disabled={busy} onClick={() => removing(`${dayText(s.day)} 근무를 지울까요?`, () => TeamApi.removeShift(s.id))}><Icon name="trash" size={18} /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="급여 지급 적기" sub="실제로 보낸 뒤에 적어 주세요">
        <form className="team-form" onSubmit={addPay}>
          <div className="sup-add-row">
            <label><span className="label">금액(원)</span><input className="input" inputMode="numeric" value={comma(amount)} onChange={(e) => setPay({ id: pay?.id ?? newId(), paidOn, amount: digits(e.target.value) })} /></label>
            <label><span className="label">준 날</span><input type="date" className="input" value={paidOn} max={today} onChange={(e) => setPay({ id: pay?.id ?? newId(), amount, paidOn: e.target.value })} /></label>
          </div>
          <Button type="submit" variant="soft" block disabled={busy || !Number(amount) || !paidOn}>지급 적기</Button>
        </form>
        {pays.length > 0 && (
          <ul className="team-list">
            {pays.map((p) => (
              <li key={p.id}>
                <span><strong>{dayText(p.paidOn)}에 지급</strong></span>
                <b>{won(p.amount)}</b>
                <button type="button" aria-label={`${dayText(p.paidOn)} 지급 기록 지우기`} disabled={busy} onClick={() => removing('이 지급 기록을 지울까요?', () => TeamApi.removePay(p.id))}><Icon name="trash" size={18} /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </OwnerPage>
  )
}
