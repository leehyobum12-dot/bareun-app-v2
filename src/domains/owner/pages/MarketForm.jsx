// 가게 물건 거래: 거래에 쓸 정보 적기, 글 올리고 고치기
import { useRef, useState } from 'react'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { MARKET_BANNED, MARKET_INFO_DOC, MARKET_SUMMARY } from '@/shared/legal/marketRules'
import { newId } from '@/shared/utils/id'
import OwnerPage from '../components/OwnerPage'
import { MarketApi } from '../api/market.api'
import { useMarketSave, usePhotos } from '../hooks/useMarket'
import { CATEGORIES, checksOf, KINDS, missing } from '../lib/market'
import { shrinkPhoto } from '../lib/photo'

const MAX_PHOTOS = 5

export function ConsentRows({ doc }) {
  return (
    <section className="ow-consent">
      <h3>{doc.title}</h3>
      <dl>{doc.rows.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
    </section>
  )
}

/** onDone이 없으면 저장한 뒤 그 자리에서 글 올리기로 이어진다 */
export function MarketPerson({ store, data, onBack, onRules, onDone }) {
  const { busy, save } = useMarketSave(store.id)
  const me = data.me
  const [form, setForm] = useState({ phone: me?.phone ?? '', name: me?.name ?? '', email: me?.email ?? '', mail_no: me?.mail_no ?? '' })
  const [rules, setRules] = useState(Boolean(me))
  const [info, setInfo] = useState(false)
  const field = (key) => ({ className: 'input', value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) })
  const submit = async (e) => {
    e.preventDefault()
    if (await save(() => MarketApi.savePerson(store.id, { ...form, rules, info }), '정보를 저장했어요.')) onDone?.()
  }
  return (
    <OwnerPage title="거래에 쓰는 내 정보" sub="연락이 이어지기 전에는 아무에게도 보이지 않아요" onBack={onBack}>
      <form className="mk-stack" onSubmit={submit}>
        <section className="card desk-card">
          <h2>먼저 읽어 주세요</h2>
          <ol className="mk-summary">{MARKET_SUMMARY.map((line) => <li key={line}>{line}</li>)}</ol>
          <button type="button" className="ow-consent-link" onClick={onRules}>이용 규칙 전체 보기</button>
          <label className="ow-consent-check"><input type="checkbox" checked={rules} onChange={() => setRules(!rules)} /><span>이용 규칙을 읽었고 동의합니다</span></label>
        </section>
        <section className="card desk-card">
          <h2>내 정보</h2>
          <label><span className="label">전화번호</span><input {...field('phone')} type="tel" autoComplete="tel" maxLength={14} placeholder="010-1234-5678" /></label>
          <p className="field-hint">물건을 팔거나 나누려면 아래도 적어 주세요. 사업자가 팔 때는 사는 사람에게 신원을 알려야 해요. 상호, 주소, 사업자등록번호는 심사받은 가게 정보를 써요.</p>
          <label><span className="label">대표자 이름</span><input {...field('name')} maxLength={40} /></label>
          <label><span className="label">이메일</span><input {...field('email')} type="email" autoComplete="email" maxLength={100} /></label>
          <label><span className="label">통신판매업 신고번호 (신고했다면)</span><input {...field('mail_no')} maxLength={40} /></label>
        </section>
        <section className="card desk-card">
          <ConsentRows doc={MARKET_INFO_DOC} />
          <label className="ow-consent-check"><input type="checkbox" checked={info} onChange={() => setInfo(!info)} /><span>거래에 쓰는 정보를 모으고 쓰는 데 동의합니다</span></label>
          <Button type="submit" block disabled={busy || !rules || !info || !form.phone.trim()}>{busy ? '저장 중…' : '저장하기'}</Button>
        </section>
      </form>
    </OwnerPage>
  )
}

const EMPTY = { kind: 'sell', category: '', title: '', price: '', bought: '', state: '', faults: '', electric: false, gas: '', mark: '', pickup: '', photos: [] }
const toForm = (post) => ({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, post[k] ?? EMPTY[k]])), price: post.price ? String(post.price) : '' })

function Pick({ label, options, value, onChange }) {
  return (
    <div><span className="label">{label}</span>
      <div className="desk-chips" role="group" aria-label={label}>
        {options.map(([key, name]) => <button key={String(key)} type="button" className={`chip desk-chip ${value === key ? 'on' : ''}`} aria-pressed={value === key} onClick={() => onChange(key)}>{name}</button>)}
      </div>
    </div>
  )
}

export function MarketForm({ store, data, userId, post, onOpen, onBack, onRules }) {
  const toast = useToast()
  const { busy, save } = useMarketSave(store.id)
  const fileRef = useRef(null)
  const [id] = useState(() => post?.id ?? newId())
  const [form, setForm] = useState(() => (post ? toForm(post) : EMPTY))
  const [checked, setChecked] = useState([])
  const [adding, setAdding] = useState(false)
  const urls = usePhotos(form.photos)
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const field = (key) => ({ className: 'input', value: form[key], onChange: (e) => set(key, e.target.value) })
  const want = form.kind === 'want'
  const checks = checksOf(form)
  const entry = {
    ...form, title: form.title.trim(), state: form.state.trim(), faults: form.faults.trim(), mark: form.mark.trim(),
    price: form.kind === 'give' || form.price === '' ? null : Number(form.price), gas: form.gas || null,
  }
  const why = missing({ ...entry, photos: form.photos.length })
  const needInfo = !want && !(data.me.name && data.me.email)

  const addPhotos = async (files) => {
    setAdding(true)
    try {
      for (const file of [...files].slice(0, MAX_PHOTOS - form.photos.length)) {
        const path = await MarketApi.addPhoto(userId, await shrinkPhoto(file))
        setForm((f) => ({ ...f, photos: [...f.photos, path] }))
      }
    } catch (e) {
      toast.error(e.message)
    } finally {
      setAdding(false)
      fileRef.current.value = ''
    }
  }
  const submit = async (e) => {
    e.preventDefault()
    const done = await save(() => MarketApi.savePost(id, store.id, { ...entry, checked: checks.every((c) => checked.includes(c)) }), post ? '글을 고쳤어요.' : '글을 올렸어요.')
    if (done) onOpen('market-mine')
  }
  return (
    <OwnerPage title={post ? '글 고치기' : '글 올리기'} sub={`${store.si ?? ''} ${store.emd ?? ''}까지만 보이고 가게 이름과 전화번호는 보이지 않아요`.trim()} onBack={onBack}>
      <form className="mk-stack" onSubmit={submit}>
        <section className="card desk-card">
          {!post && <Pick label="글 종류" options={Object.entries(KINDS)} value={form.kind} onChange={(kind) => set('kind', kind)} />}
          {needInfo && (
            <div className="mk-warn">
              <p>팔거나 나누려면 대표자 이름과 이메일이 필요해요.</p>
              <Button type="button" size="sm" onClick={() => onOpen('market-info')}>내 정보 적기</Button>
            </div>
          )}
          <Pick label="물건 종류" options={Object.entries(CATEGORIES)} value={form.category} onChange={(category) => set('category', category)} />
          <label><span className="label">물건 이름</span><input {...field('title')} maxLength={40} placeholder="예) 3구 업소용 화구" /></label>
          {form.kind !== 'give' && <label><span className="label">{want ? '생각하는 가격 (원, 선택)' : '가격 (원)'}</span><input {...field('price')} type="number" inputMode="numeric" min="100" max="100000000" /></label>}
          <label><span className="label">{want ? '어떤 물건이 필요한가요' : '지금 상태'}</span><textarea {...field('state')} className="input mk-text" maxLength={300} placeholder={want ? '예) 뚝배기 30개, 지름 16cm쯤' : '예) 2년 동안 매일 썼고 겉에 흠집이 있어요'} /></label>
          {!want && (
            <>
              <label><span className="label">산 때 (선택)</span><input {...field('bought')} maxLength={30} placeholder="예) 2023년 봄" /></label>
              <label><span className="label">고장 난 곳, 고친 곳, 빠진 부품</span><textarea {...field('faults')} className="input mk-text" maxLength={300} placeholder="없으면 없다고 적어 주세요" /></label>
              <Pick label="전기를 쓰는 물건인가요" options={[[false, '아니요'], [true, '네']]} value={form.electric} onChange={(v) => set('electric', v)} />
              <Pick label="가스를 쓰는 물건인가요" options={[['', '아니요'], ['LPG', 'LPG'], ['LNG', '도시가스']]} value={form.gas} onChange={(v) => set('gas', v)} />
              {(form.electric || form.gas) && (
                <label><span className="label">인증·검사 표시 번호</span><input {...field('mark')} maxLength={60} placeholder="제품에 붙은 표시의 번호" />
                  <span className="field-hint">전기 제품은 KC 인증번호, 가스 기구는 검사 합격 표시의 번호예요. 표시가 없으면 올릴 수 없어요.</span></label>
              )}
              <label><span className="label">가져가는 방법 (선택)</span><input {...field('pickup')} maxLength={60} placeholder="예) 직접, 평일 오후" /></label>
            </>
          )}
          <div><span className="label">사진 {form.photos.length}/{MAX_PHOTOS}</span>
            <div className="mk-pics">
              {form.photos.map((path, i) => (
                <span key={path}>{urls[path] && <img src={urls[path]} alt={`올린 사진 ${i + 1}`} />}
                  <button type="button" aria-label={`사진 ${i + 1} 빼기`} onClick={() => set('photos', form.photos.filter((p) => p !== path))}><Icon name="close" size={16} /></button></span>
              ))}
              {form.photos.length < MAX_PHOTOS && <button type="button" className="mk-add" disabled={adding} onClick={() => fileRef.current.click()}><Icon name="plus" size={22} />{adding ? '올리는 중…' : '사진 고르기'}</button>}
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden aria-label="물건 사진" onChange={(e) => addPhotos(e.target.files)} />
            <p className="field-hint">직접 찍은 것만 올려 주세요. 사람 얼굴이나 개인정보가 보이지 않게 해 주세요. 사진에 숨은 촬영 위치는 지우고 올려요.</p>
          </div>
        </section>
        <section className="card desk-card">
          <h2>올리기 전에 모두 확인해 주세요</h2>
          <details className="mk-ban"><summary>팔면 안 되는 물건 보기</summary><ul>{MARKET_BANNED.map((b) => <li key={b}>{b}</li>)}</ul></details>
          {checks.map((c) => (
            <label key={c} className="ow-consent-check"><input type="checkbox" checked={checked.includes(c)} onChange={() => setChecked((list) => (list.includes(c) ? list.filter((x) => x !== c) : [...list, c]))} /><span>{c}</span></label>
          ))}
          {why && form.title && <p className="field-hint" role="status">{why}</p>}
          <Button type="submit" block disabled={busy || adding || needInfo || Boolean(why) || !checks.every((c) => checked.includes(c))}>{busy ? '저장 중…' : post ? '고친 내용 저장하기' : '글 올리기'}</Button>
          <button type="button" className="ow-consent-link" onClick={onRules}>이용 규칙 전체 보기</button>
        </section>
      </form>
    </OwnerPage>
  )
}
