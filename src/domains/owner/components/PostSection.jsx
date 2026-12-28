// 사장님 소식 올리기와 내 소식. 관리자가 "사장님 소식과 팔로우"를 켰을 때 가게 소식 칸 대신 나온다
import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { useToast } from '@/shared/ui/ToastProvider'
import { newId } from '@/shared/utils/id'
import { useAuth } from '@/domains/auth'
import { FeedApi } from '@/domains/feed/api/feed.api'
import { useNewsPhotos } from '@/domains/feed/hooks/useFeed'
import { MAX_BODY, MAX_PHOTOS, POST_KINDS, postDay } from '@/domains/feed/lib/post'
import { DeskApi } from '../api/desk.api'
import { useDeskSave } from '../hooks/useDesk'
import { shrinkPhoto } from '../lib/photo'
import '@/domains/feed/components/feed.css'
import '../pages/market.css'

const empty = () => ({ id: newId(), kind: 'menu', title: '', body: '', photos: [], mine: false })
const WHY_HIDDEN = {
  report: '사진에 대한 신고가 들어와 확인하는 동안 가려 두었어요.',
  admin: '운영 기준에 맞지 않아 손님에게 보이지 않아요.',
}

function PostForm({ store }) {
  const { user } = useAuth()
  const toast = useToast()
  const { busy, save } = useDeskSave(store.id)
  const fileRef = useRef(null)
  const [form, setForm] = useState(empty)
  const [adding, setAdding] = useState(false)
  const urls = useNewsPhotos(form.photos)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const addPhotos = async (files) => {
    setAdding(true)
    try {
      for (const file of [...files].slice(0, MAX_PHOTOS - form.photos.length)) {
        const path = await FeedApi.addPhoto(user.id, await shrinkPhoto(file))
        setForm((f) => ({ ...f, photos: [...f.photos, path], mine: false })) // 사진이 바뀌면 다시 확인받는다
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
    const { id, ...post } = form
    if (await save(() => FeedApi.add(id, store.id, post), '소식을 올렸어요.')) setForm(empty())
  }
  return (
    <form className="card desk-card" onSubmit={submit}>
      <h2>사장님 소식 올리기</h2>
      <p className="field-hint">가게 상세와 팔로우한 손님의 화면에 보여요. 할인은 위의 행사에 올려 주세요.</p>
      <div className="desk-chips" role="group" aria-label="소식 종류">
        {Object.entries(POST_KINDS).map(([key, name]) => (
          <button key={key} type="button" className={`chip desk-chip ${form.kind === key ? 'on' : ''}`} aria-pressed={form.kind === key} onClick={() => set({ kind: key })}>{name}</button>
        ))}
      </div>
      <div><span className="label">사진 (선택) {form.photos.length}/{MAX_PHOTOS}</span>
        <div className="mk-pics">
          {form.photos.map((path, i) => (
            <span key={path}>{urls[path] && <img src={urls[path]} alt={`올린 사진 ${i + 1}`} />}
              <button type="button" aria-label={`사진 ${i + 1} 빼기`} onClick={() => set({ photos: form.photos.filter((p) => p !== path) })}><Icon name="close" size={16} /></button></span>
          ))}
          {form.photos.length < MAX_PHOTOS && <button type="button" className="mk-add" disabled={adding} onClick={() => fileRef.current.click()}><Icon name="plus" size={22} />{adding ? '올리는 중…' : '사진 고르기'}</button>}
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden aria-label="소식 사진" onChange={(e) => addPhotos(e.target.files)} />
      </div>
      <label><span className="label">제목 (선택)</span><input className="input" value={form.title} maxLength={40} placeholder="예) 오늘 옥돔이 들어왔어요" onChange={(e) => set({ title: e.target.value })} /></label>
      <div>
        <label><span className="label">내용</span>
          <textarea className="textarea" rows={4} maxLength={MAX_BODY} value={form.body} placeholder="예) 아침에 받은 옥돔으로 구이 정식을 해요. 12시 전에 오시면 바로 드실 수 있어요." onChange={(e) => set({ body: e.target.value })} /></label>
        <p className="field-hint desk-count">{form.body.length} / {MAX_BODY}</p>
      </div>
      <p className="field-hint">손님 이름이나 휴대폰 번호, ‘당뇨에 좋다’처럼 병이 낫는다는 말, 술을 깎아 주거나 덤으로 준다는 말은 올릴 수 없어요.</p>
      {form.photos.length > 0 && (
        <label className="ow-consent-check"><input type="checkbox" checked={form.mine} onChange={() => set({ mine: !form.mine })} /><span>내가 찍은 사진이고, 손님 얼굴이 없어요</span></label>
      )}
      <Button type="submit" block disabled={busy || adding || form.body.trim().length < 2 || (form.photos.length > 0 && !form.mine)}>{busy ? '올리는 중…' : '소식 올리기'}</Button>
    </form>
  )
}

function MyPosts({ store }) {
  const confirm = useConfirm()
  const { busy, save } = useDeskSave(store.id)
  // 열쇠가 ['owner', 'desk', 가게]로 시작해서 저장하면 함께 새로 받는다
  const { data, isError, refetch } = useQuery({ queryKey: ['owner', 'desk', store.id, 'posts'], queryFn: () => FeedApi.desk(store.id) })
  const urls = useNewsPhotos(data?.posts.flatMap((p) => p.photos) ?? [])
  const remove = async (post) => (await confirm('이 소식을 지울까요?\n\n지우면 되돌릴 수 없어요.', { danger: true, confirmLabel: '지우기' })) && save(() => DeskApi.removeNews(post.id), '소식을 지웠어요.')
  if (!data) return isError && <section className="card desk-card"><h2>내 소식</h2><p className="field-hint">올린 소식을 불러오지 못했어요.</p><Button type="button" size="sm" variant="ghost" onClick={() => refetch()}>다시 시도</Button></section>
  return (
    <section className="card desk-card">
      <h2>내 소식</h2>
      <dl className="fd-count">
        <div><dt>팔로우한 손님</dt><dd>{data.followers.toLocaleString()}명</dd></div>
        <div><dt>이번 달 소식</dt><dd>{data.month}개</dd></div>
      </dl>
      <p className="field-hint">누가 팔로우했는지는 손님의 개인정보라 보여 드리지 않아요.</p>
      {data.posts.length > 0 && (
        <ul className="desk-news">
          {data.posts.map((n) => (
            <li key={n.id}>
              <div>
                <small>{POST_KINDS[n.kind]} · {postDay(n.at)}</small>
                {n.title && <strong className="fd-title">{n.title}</strong>}
                <p>{n.body}</p>
                {n.photos.some((path) => urls[path]) && <div className="fd-thumbs">{n.photos.filter((path) => urls[path]).map((path, i) => <img key={path} src={urls[path]} alt={`소식 사진 ${i + 1}`} loading="lazy" />)}</div>}
                {n.hidden && <small className="desk-hidden">{WHY_HIDDEN[n.why ?? 'admin']} 다르게 생각하시면 신고 · 문의로 알려 주세요.</small>}
              </div>
              <button type="button" disabled={busy} onClick={() => remove(n)} aria-label={`소식 지우기: ${(n.title || n.body).slice(0, 20)}`}><Icon name="trash" /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default function PostSection({ store }) {
  return <><PostForm store={store} /><MyPosts store={store} /></>
}
