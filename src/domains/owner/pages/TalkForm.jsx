// 사장님 이야기: 내 가게 소개 적기, 글 쓰고 고치기
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import { TALK_INFO_DOC, TALK_STYLE_DOC, TALK_SUMMARY } from '@/shared/legal/talkRules'
import { FOODS } from '@/domains/restaurant/constants'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import { TalkApi } from '../api/talk.api'
import { useTalkSave } from '../hooks/useTalk'
import { CHECKS, contactIn, HOLDS, holdIn, savedText, STAFF, STYLES, TOPICS } from '../lib/talk'
import { ConsentRows } from './MarketForm'

const FOOD_NAMES = [...FOODS.map((f) => f.name), '그 밖']

/** 고른 것을 다시 누르면 풀린다 (off가 있을 때) */
function Pick({ label, options, value, onChange, off }) {
  return (
    <div><span className="label">{label}</span>
      <div className="desk-chips" role="group" aria-label={label}>
        {options.map(([key, name]) => (
          <button key={key} type="button" className={`chip desk-chip ${value === key ? 'on' : ''}`} aria-pressed={value === key} onClick={() => onChange(off && value === key ? null : key)}>{name}</button>
        ))}
      </div>
    </div>
  )
}

/** 자동 확인에 걸린 것. 연락처는 지워야 하고, 나머지는 고치지 않으면 운영자가 먼저 본다. all: 지금은 모든 글을 운영자가 먼저 본다 */
export function Caught({ text, all }) {
  const contact = contactIn(text)
  const hold = HOLDS[holdIn(text)]
  return (
    <div role="status">
      {contact && <p className="tk-stop"><strong>이대로는 올릴 수 없어요</strong>{contact}</p>}
      {hold && <p className="tk-stop soft"><strong>{hold[0]}</strong>{hold[1]} {all ? '이대로는 보이지 않을 수 있어요.' : '고치지 않으면 운영자가 확인한 뒤에 보여요.'}</p>}
      {all && !contact && !hold && <p className="field-hint">지금은 운영자가 모든 글과 댓글을 확인한 뒤에 보여요.</p>}
    </div>
  )
}

const Check = ({ on, onChange, children }) => (
  <label className="ow-consent-check"><input type="checkbox" checked={on} onChange={() => onChange(!on)} /><span>{children}</span></label>
)

/** onDone이 없으면 저장한 뒤 그 자리에서 글쓰기로 이어진다 */
export function TalkMe({ store, data, onBack, onRules, onDone }) {
  const { busy, save } = useTalkSave(store.id)
  const me = data.me
  const [form, setForm] = useState({
    name: me?.name ?? '', food: me?.food ?? (FOOD_NAMES.includes(store.food_kind) ? store.food_kind : ''), staff: me?.staff ?? '',
    ...Object.fromEntries(STYLES.map(([key]) => [key, me?.[key] ?? null])),
  })
  const styled = STYLES.some(([key]) => form[key])
  const [rules, setRules] = useState(Boolean(me))
  const [info, setInfo] = useState(Boolean(me))
  const [style, setStyle] = useState(Boolean(me && STYLES.some(([key]) => me[key])))
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const why = !form.food ? '업종을 골라 주세요.' : !form.staff ? '함께 일하는 직원 수를 골라 주세요.' : form.name.trim().length < 2 ? '별명을 적어 주세요.'
    : !rules || !info ? '이용 규칙과 정보 안내에 동의하면 시작할 수 있어요.' : styled && !style ? '운영 방식을 쓰는 데 동의하거나, 고른 것을 다시 눌러 풀어 주세요.' : null
  const submit = async (e) => {
    e.preventDefault()
    if (await save(() => TalkApi.savePerson(store.id, { ...form, name: form.name.trim(), rules, info, style: styled && style }), '소개를 저장했어요.')) onDone?.()
  }
  return (
    <OwnerPage title="내 가게 소개" sub="비슷한 가게의 글을 골라 드려요. 손님에게는 보이지 않아요" className="tk-page" onBack={onBack}>
      <form className="tk-stack" onSubmit={submit}>
        <section className="card desk-card">
          <h2>글에 함께 보여요</h2>
          <label><span className="label">별명</span><input className="input" value={form.name} maxLength={12} placeholder="예) 밤골목 솥" onChange={(e) => set('name')(e.target.value)} />
            <span className="field-hint">가게 이름이나 본인 이름은 쓰지 마세요.</span></label>
          <Pick label="업종" options={FOOD_NAMES.map((name) => [name, name])} value={form.food} onChange={set('food')} />
          <Pick label="함께 일하는 직원" options={Object.entries(STAFF)} value={form.staff} onChange={set('staff')} />
        </section>
        <section className="card desk-card">
          <h2>우리 가게는 이런 편이에요 (선택)</h2>
          <p className="field-hint">고르지 않아도 돼요. 글에는 보이지 않고, 비슷한 가게를 찾을 때만 써요.</p>
          {STYLES.map(([key, label, names]) => <Pick key={key} off label={label} options={Object.entries(names)} value={form[key]} onChange={set(key)} />)}
          {styled && <><ConsentRows doc={TALK_STYLE_DOC} /><Check on={style} onChange={setStyle}>고른 운영 방식을 비슷한 가게를 찾는 데 쓰는 데 동의합니다 (선택)</Check></>}
        </section>
        <section className="card desk-card">
          <h2>먼저 읽어 주세요</h2>
          <ol className="tk-summary">{TALK_SUMMARY.map((line) => <li key={line}>{line}</li>)}</ol>
          <button type="button" className="ow-consent-link" onClick={onRules}>이용 규칙 전체 보기</button>
          <Check on={rules} onChange={setRules}>이용 규칙을 읽었고 동의합니다</Check>
          <ConsentRows doc={TALK_INFO_DOC} />
          <Check on={info} onChange={setInfo}>게시판에 쓰는 정보를 모으고 쓰는 데 동의합니다</Check>
          <p className="field-hint" role="status">{why}</p>
          <Button type="submit" block disabled={busy || Boolean(why)}>{busy ? '저장 중…' : me ? '저장하기' : '시작하기'}</Button>
        </section>
      </form>
    </OwnerPage>
  )
}

export function TalkForm({ store, data, post, onOpen, onBack, onRules }) {
  const { busy, save } = useTalkSave(store.id)
  const [id] = useState(() => post?.id ?? newId())
  const [form, setForm] = useState({ topic: post?.topic ?? '', title: post?.title ?? '', body: post?.body ?? '' })
  const [checked, setChecked] = useState([])
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const text = `${form.title}\n${form.body}`
  const why = !form.topic ? '이야깃거리를 골라 주세요.' : form.title.trim().length < 2 ? '제목을 적어 주세요.' : form.body.trim().length < 2 ? '내용을 적어 주세요.'
    : contactIn(text) ? '연락처와 바깥 주소를 지우면 올릴 수 있어요.' : checked.length < CHECKS.length ? '확인할 것을 모두 확인해 주세요.' : null
  const submit = async (e) => {
    e.preventDefault()
    if (await save(() => TalkApi.savePost(id, store.id, { topic: form.topic, title: form.title.trim(), body: form.body.trim(), checked: true }), savedText('글을'))) onOpen('talk-mine')
  }
  return (
    <OwnerPage title={post ? '글 고치기' : '글쓰기'} sub="별명, 업종, 직원 규모만 함께 보여요" className="tk-page" onBack={onBack}>
      <form className="tk-stack" onSubmit={submit}>
        <section className="card desk-card">
          <Pick label="이야깃거리" options={Object.entries(TOPICS)} value={form.topic} onChange={set('topic')} />
          <label><span className="label">제목</span><input className="input" value={form.title} maxLength={60} placeholder="예) 남은 육수는 어떻게 보관하세요?" onChange={(e) => set('title')(e.target.value)} /></label>
          <label><span className="label">내용</span><textarea className="input tk-text tall" value={form.body} maxLength={2000} onChange={(e) => set('body')(e.target.value)} /></label>
          <Caught text={text} all={data.check_all} />
        </section>
        <section className="card desk-card">
          <h2>올리기 전에</h2>
          {CHECKS.map((c) => <Check key={c} on={checked.includes(c)} onChange={(on) => setChecked((list) => (on ? [...list, c] : list.filter((x) => x !== c)))}>{c}</Check>)}
          <button type="button" className="ow-consent-link" onClick={onRules}>올릴 수 없는 글 보기</button>
          <p className="field-hint" role="status">{why}</p>
          <Button type="submit" block disabled={busy || Boolean(why)}>{busy ? '올리는 중…' : data.check_all || holdIn(text) ? '운영자 확인 요청하기' : post ? '고친 글 올리기' : '글 올리기'}</Button>
        </section>
      </form>
    </OwnerPage>
  )
}
