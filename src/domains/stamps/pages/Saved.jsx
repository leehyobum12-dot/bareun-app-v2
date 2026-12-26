// 저장한 식당 (/saved): 단골, 관심, 같이 고르기
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import { MAX_PICKS } from '@/domains/picks/lib/draw'
import { districtOf } from '@/shared/constants/region'
import { useStamps } from '../hooks/useStamps'
import { isIn, KINDS } from '../components/SaveKinds'
import '../components/stamps.css'
import { placeName, storeName, tr } from '@/core/i18n'

const ABOUT = {
  regular: '자주 가는 식당이에요. 인증이나 영업시간이 바뀌면 알려 드려요.',
  wish: '가 보고 싶은 식당이에요. 인증이나 영업시간이 바뀌면 알려 드려요.',
  together: '친구와 고를 식당이에요. 2곳에서 5곳을 골라 링크로 보내면 친구가 투표해요.',
}

export default function Saved() {
  const navigate = useNavigate()
  const { data } = useStamps()
  const [tab, setTab] = useState(new URLSearchParams(window.location.search).get('tab') ?? 'regular')
  const together = data?.saved.filter((s) => s.together) ?? []
  const [picked, setPicked] = useState(null)
  const chosen = picked ?? together.slice(0, 3).map((s) => s.id)
  const list = data?.saved.filter((s) => isIn(s, tab)) ?? []
  const toggle = (id) => setPicked(chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id].slice(-MAX_PICKS))

  return (
    <MobileFrame as="main" wide>
      <div className="stamps sv">
        <div className="stamps-top">
          <button className="ow-back" onClick={() => navigate(-1)} aria-label={tr('뒤로')}><Icon name="arrow-left" size={24} /></button>
          <h1>{tr('저장한 식당')}</h1>
        </div>
        <div className="sv-tabs" role="tablist">
          {KINDS.map(({ key, name }) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
              {tr(name)}<b>{data?.saved.filter((s) => isIn(s, key)).length ?? ''}</b>
            </button>
          ))}
        </div>
        <p className="sv-about">{tr(ABOUT[tab])}</p>
        <section className="card">
          <ul className="stamps-stores">
            {list.map((s) => {
              const visits = data.places.find((p) => p.id === s.id)?.visits
              return (
                <li key={s.id}>
                  {tab === 'together' && <button type="button" className="sv-check" role="checkbox" aria-checked={chosen.includes(s.id)} aria-label={storeName(s.store_name)} onClick={() => toggle(s.id)}><i><Icon name="check" size={18} /></i></button>}
                  <button type="button" className="st-open" onClick={() => navigate(`/r/${s.id}`, { state: { fromApp: true } })}>
                    <Dish store={s} />
                    <span><strong>{storeName(s.store_name)}</strong><small>{placeName(districtOf(s), s.emd)}{visits ? ` · ${tr('{visits}번 다녀왔어요', { visits })}` : ''}</small></span>
                  </button>
                  <button type="button" className="st-remove">{tab === 'together' ? tr('빼기') : tr('저장 풀기')}</button>
                </li>
              )
            })}
          </ul>
        </section>
        {tab === 'together' && (
          <div className="sv-foot"><Button size="lg" block disabled={chosen.length < 2}><Icon name="share" size={20} />{tr('{n}곳으로 투표 만들기', { n: chosen.length })}</Button></div>
        )}
      </div>
    </MobileFrame>
  )
}
