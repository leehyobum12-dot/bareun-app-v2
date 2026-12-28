// 손님에게 알리기: 평소와 다른 영업, 행사, 가게 소식
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { addDays, dayText, todayKst } from '@/shared/utils/day'
import { newId } from '@/shared/utils/id'
import { noticeText } from '@/shared/utils/storeToday'
import OwnerPage from '../components/OwnerPage'
import { DeskApi } from '../api/desk.api'
import { useDeskSave } from '../hooks/useDesk'
import EventSection from '../components/EventSection'
import PostSection from '../components/PostSection'
import { useFeedOn } from '@/domains/feed/hooks/useFeed'
import './owner.css'
import './supply.css'
import './desk.css'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

const STATUS = [[null, '평소대로'], ['closed', '쉬어요'], ['sold_out', '재료가 떨어졌어요'], ['hours', '시간이 달라요']]
const NOTE = {
  closed: ['쉬는 까닭 (선택)', '예) 가족 행사로 쉬어요'],
  sold_out: ['덧붙일 말 (선택)', '예) 내일 11시에 다시 열어요'],
  hours: ['바뀐 시간', '예) 오늘은 5시까지만 해요'],
}
const MAX_NEWS = 200

function TodayForm({ store, notice }) {
  const today = todayKst()
  const { busy, save } = useDeskSave(store.id)
  const [form, setForm] = useState(() => ({ status: notice?.status ?? null, from: notice?.from ?? today, to: notice?.to ?? today, note: notice?.note ?? '' }))
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const { status, note } = form
  const range = status === 'closed' ? form : { from: today, to: today }
  const wrongDays = status === 'closed' && (!form.from || !form.to || form.to < form.from || form.to < today)
  const submit = (e) => {
    e.preventDefault()
    save(() => DeskApi.setToday(store.id, { ...form, note: status ? note : null }), status ? '손님에게 알렸어요.' : '평소대로 영업한다고 바꿨어요.')
  }
  return (
    <form className="card desk-card" onSubmit={submit}>
      <h2>평소와 다른 영업</h2>
      <div className="desk-chips" role="group" aria-label="영업 상태">
        {STATUS.map(([key, name]) => (
          <button key={name} type="button" className={`chip desk-chip ${status === key ? 'on' : ''}`} aria-pressed={status === key} onClick={() => set({ status: key })}>{name}</button>
        ))}
      </div>
      {status === 'closed' && (
        <div className="desk-days">
          <label><span className="label">쉬는 첫날</span>
            <input type="date" className="input" value={form.from} min={form.from < today ? form.from : today} max={addDays(today, 60)}
              onChange={(e) => set({ from: e.target.value, to: form.to < e.target.value ? e.target.value : form.to })} /></label>
          <label><span className="label">마지막 날</span>
            <input type="date" className="input" value={form.to} min={form.from || today} max={addDays(form.from || today, 60)} onChange={(e) => set({ to: e.target.value })} /></label>
        </div>
      )}
      {status && (
        <>
          <label><span className="label">{NOTE[status][0]}</span>
            <input className="input" value={note} maxLength={60} placeholder={NOTE[status][1]} onChange={(e) => set({ note: e.target.value })} /></label>
          {!wrongDays && (
            <div className="desk-preview">
              <small>손님에게 이렇게 보여요</small>
              <strong>{noticeText({ status, ...range }, today)}</strong>
              {note.trim() && <span>{note.trim()}</span>}
            </div>
          )}
        </>
      )}
      {wrongDays && <p className="field-error" role="alert">쉬는 날짜를 확인해 주세요.</p>}
      <Button type="submit" block disabled={busy || wrongDays || (status === 'hours' && !note.trim()) || (!status && !notice)}>{busy ? '저장 중…' : status ? '손님에게 알리기' : '평소대로 바꾸기'}</Button>
    </form>
  )
}

function NewsForm({ store }) {
  const { busy, save } = useDeskSave(store.id)
  const [draft, setDraft] = useState(() => ({ id: newId(), body: '' }))
  const submit = async (e) => {
    e.preventDefault()
    if (await save(() => DeskApi.addNews(draft.id, store.id, draft.body), '소식을 올렸어요.')) setDraft({ id: newId(), body: '' })
  }
  return (
    <form className="card desk-card" onSubmit={submit}>
      <h2>가게 소식</h2>
      <p className="field-hint">가게 상세에 최근 소식 3개가 60일 동안 보여요.</p>
      <div>
        <textarea className="textarea" rows={3} maxLength={MAX_NEWS} aria-label="소식 내용" value={draft.body}
          placeholder="예) 오늘 들어온 옥돔으로 구이 정식을 시작했어요. 12시 전에 오시면 바로 드실 수 있어요."
          onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))} />
        <p className="field-hint desk-count">{draft.body.length} / {MAX_NEWS}</p>
      </div>
      <p className="field-hint">손님 이름이나 전화번호, ‘당뇨에 좋다’처럼 병이 낫는다는 말은 적지 말아 주세요.</p>
      <Button type="submit" block disabled={busy || draft.body.trim().length < 2}>{busy ? '올리는 중…' : '소식 올리기'}</Button>
    </form>
  )
}

export default function StoreTell({ store, desk }) {
  const confirm = useConfirm()
  const feedOn = useFeedOn()
  const { busy, save } = useDeskSave(store.id)
  const remove = async (news) => (await confirm('이 소식을 지울까요?\n\n지우면 되돌릴 수 없어요.', { danger: true, confirmLabel: '지우기' })) && save(() => DeskApi.removeNews(news.id), '소식을 지웠어요.')
  return (
    <OwnerPage title="손님에게 알리기" cols>
      <TodayForm key={JSON.stringify(desk.today)} store={store} notice={desk.today} />
      <EventSection store={store} />
      {feedOn ? <PostSection store={store} /> : <NewsForm store={store} />}
      {!feedOn && desk.news.length > 0 && (
        <section className="card desk-card">
          <h2>올린 소식</h2>
          <ul className="desk-news">
            {desk.news.map((n) => (
              <li key={n.id}>
                <div><small>{dayText(new Date(n.at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }))}</small><p>{n.body}</p>
                  {n.hidden && <small className="desk-hidden">관리자가 숨겨서 손님에게 보이지 않아요. 궁금한 점은 문의로 알려 주세요.</small>}</div>
                <button type="button" disabled={busy} onClick={() => remove(n)} aria-label={`소식 지우기: ${n.body.slice(0, 20)}`}><Icon name="trash" /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </OwnerPage>
  )
}
