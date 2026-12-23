// 식당 추천하기 (/local/new). 영업 중인 식당에서 골라야 해서 없는 곳이나 이미 인증 식당인 곳은 보낼 수 없다
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { useAppState } from '@/shared/hooks/useAppState'
import { useDebounce } from '@/shared/hooks/useDebounce'
import LocalFrame from '../components/LocalFrame'
import { LocalApi } from '../api/local.api'
import { useLocalChange } from '../hooks/useLocal'
import { MAX_LINE, MIN_LINE, placeOf, TAGS } from '../lib/local'

function StoreFinder({ onPick }) {
  const [text, setText] = useState('')
  const query = useDebounce(text.trim(), 350)
  const ready = query.replace(/\s/g, '').length >= 2
  const { data, isError, isFetching, refetch } = useQuery({ queryKey: ['local-find', query], queryFn: () => LocalApi.find(query), enabled: ready })
  return (
    <>
      <div className="lc-search">
        <Icon name="search" size={22} />
        <input className="input" type="search" value={text} maxLength={40} enterKeyHint="search" aria-label="식당 이름" placeholder="식당 이름을 두 글자 이상" onChange={(e) => setText(e.target.value)} />
      </div>
      <div role="status">
        {!ready ? <p className="lc-hint">영업 중인 제주 식당에서 찾아요. 카페와 빵집은 아직 찾을 수 없어요.</p>
          : isError ? <p className="lc-hint">식당을 찾지 못했어요. <button type="button" className="lc-link" onClick={() => refetch()}>다시 시도</button></p>
          : !data || isFetching ? <p className="lc-hint">찾는 중이에요.</p>
          : !data.length && <p className="lc-hint">이 이름으로 영업 중인 식당이 없어요. 간판과 신고한 이름이 다를 수 있으니 짧게 다시 찾아 보세요.</p>}
      </div>
      {ready && data?.length > 0 && (
        <ul className="lc-found">
          {data.map((s) => (
            <li key={s.no}>
              <button type="button" disabled={Boolean(s.certified)} onClick={() => onPick(s)}>
                <strong>{s.store_name}</strong><small>{s.certified ? '이미 인증 식당으로 소개하고 있어요' : s.road_name ?? s.lot_num}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export default function LocalNew() {
  const navigate = useNavigate()
  const toast = useToast()
  const off = useAppState().off.local
  const given = useLocation().state?.store
  const [store, setStore] = useState(given ?? null)
  const [tags, setTags] = useState([])
  const [line, setLine] = useState('')
  const [honest, setHonest] = useState(false)
  const text = line.trim().replace(/\s+/g, ' ')
  const send = useLocalChange(LocalApi.send, () => {
    toast.success('추천을 받았어요. 고맙습니다!')
    navigate('/local/mine', { replace: true })
  })
  const missing = !store ? '식당을 골라 주세요' : !tags.length ? '좋았던 점을 골라 주세요' : text.length < MIN_LINE ? `소개를 ${MIN_LINE}자 이상 적어 주세요` : !honest && '아래 약속을 확인해 주세요'
  const submit = (e) => {
    e.preventDefault()
    if (!missing && !send.isPending) send.mutate({ no: store.no, tags, line: text, honest })
  }

  return (
    <LocalFrame title="식당 추천하기" back="/local">
      {off !== undefined ? (
        <div className="lc-in lc-body"><section className="card"><p className="lc-hint">{off || '지금은 식당 추천을 받지 않고 있어요. 잠시 후 다시 시도해 주세요.'}</p></section></div>
      ) : (
        <form onSubmit={submit}>
          <div className="lc-in lc-body">
            <section className="card">
              <h2><b>1</b>어느 식당인가요?</h2>
              {store ? (
                <div className="lc-chosen">
                  <Icon name="store" size={24} /><span><strong>{store.store_name}</strong><small>{placeOf(store)}</small></span>
                  <button type="button" className="lc-link" onClick={() => setStore(null)}>바꾸기</button>
                </div>
              ) : <StoreFinder onPick={setStore} />}
            </section>
            <section className="card">
              <h2><b>2</b>무엇이 좋았나요?</h2>
              <div className="lc-picks" role="group" aria-label="좋았던 점">
                {Object.entries(TAGS).map(([key, name]) => {
                  const on = tags.includes(key)
                  return <button key={key} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setTags(on ? tags.filter((t) => t !== key) : [...tags, key])}>{on && <Icon name="check" size={16} />}{name}</button>
                })}
              </div>
            </section>
            <section className="card">
              <h2><label htmlFor="lc-line"><b>3</b>한 줄로 소개해 주세요</label></h2>
              <textarea id="lc-line" className="textarea" rows={2} maxLength={MAX_LINE} value={line} aria-describedby="lc-line-hint" placeholder="예) 면을 매일 아침 직접 뽑아요" onChange={(e) => setLine(e.target.value.replace(/\n/g, ' '))} />
              <div className="lc-line-foot" id="lc-line-hint">
                <span>이름 없이 모두에게 보여요. 병이 나았다는 말, 사람 이름, 전화번호는 적지 말아 주세요.</span><span>{line.length}/{MAX_LINE}</span>
              </div>
            </section>
            <label className="lc-honest"><input type="checkbox" checked={honest} onChange={(e) => setHonest(e.target.checked)} /><span>내 가게나 가족, 지인의 가게가 아니고, 추천하는 대가를 받지 않았어요.</span></label>
          </div>
          <div className="lc-cta">
            <div className="lc-in"><Button type="submit" size="lg" block disabled={Boolean(missing) || send.isPending}>{send.isPending ? '보내는 중' : missing || '추천 보내기'}</Button></div>
          </div>
        </form>
      )}
    </LocalFrame>
  )
}
