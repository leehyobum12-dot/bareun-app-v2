// src/domains/owner/components/desktop/StoreSearchDesktop.jsx — PC의 우리 가게 찾기: 왼쪽 목록, 오른쪽 지도 (핸드폰은 mobile/StoreSearchMobile)
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { CLAIM_DOCS, CLAIM_STEPS } from '../../lib/claimGuide'
import { shortAddress } from '../../lib/storeSearch'
import './search.desktop.css'

const StoreMap = lazy(() => import('@/domains/restaurant/map/StoreMap'))
// 고른 가게 카드가 지도 아래쪽을 가린다
const MAP_PADDING = { top: 90, right: 90, bottom: 190, left: 90 }
const ignore = () => {}

export default function StoreSearchDesktop({ search: s, banner, onBack, onClaim, onRegister }) {
  const toast = useToast()
  const [noMap, setNoMap] = useState(false) // 지도를 그릴 수 없는 PC
  const pickedRow = useRef(null)
  const { picked, all } = s
  // 하나를 고르면 그 가게만 남겨 어디인지 크게 보여 준다. 묶음 동그라미에 숨지 않는다
  const mapStores = useMemo(() => (picked ? [picked] : all).filter((r) => r.lat && r.lng), [picked, all])

  useEffect(() => { pickedRow.current?.scrollIntoView({ block: 'nearest' }) }, [picked?.id])

  return (
    <MobileFrame wide>
      <div className="dfind">
        <section className="dfind-side">
          <header className="dfind-head">
            <button type="button" className="dfind-back" onClick={onBack}><Icon name="arrow-left" size={20} />뒤로</button>
            <h1>우리 가게 찾기</h1>
            <form className="dfind-form" role="search" onSubmit={s.search}>
              <input {...s.input} autoFocus={!s.term} />
              <Button type="submit">검색</Button>
              {s.suggestions.length > 0 && (
                <ul className="dfind-suggest" id="store-suggest" role="listbox" aria-label="이 가게인가요?">
                  {s.suggestions.map((store, i) => (
                    // 누르는 순간 입력창이 초점을 잃어 목록이 닫히지 않게 한다
                    <li key={store.id} id={`store-suggest-${i}`} role="option" aria-selected={s.active === i}
                      onMouseDown={(e) => e.preventDefault()} onClick={() => s.choose(store)}>
                      <b>{store.store_name}</b>
                      <span>{shortAddress(store.road_name || store.lot_num)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </form>
            <p className="dfind-count" role="status">
              {s.status === 'idle' && '이름 일부나 도로 이름만 써도 돼요. 띄어쓰기는 상관없어요.'}
              {s.status === 'loading' && '가게를 찾는 중이에요…'}
              {s.status === 'found' && <><b>{s.total.toLocaleString()}곳</b>을 찾았어요. 우리 가게를 골라 주세요.</>}
              {s.status === 'similar' && <>‘{s.term}’ 검색 결과가 없어요. <b>혹시 이 가게인가요?</b></>}
              {s.status === 'none' && <b>‘{s.term}’ 검색 결과가 없어요</b>}
            </p>
            {s.status === 'found' && (s.area || s.areas.length > 1 || s.areas[0]?.places.length > 1) && (
              <select className="dfind-area" aria-label="지역으로 좁히기" value={s.area} onChange={(e) => s.setArea(e.target.value)}>
                <option value="">모든 지역</option>
                {s.areas.map(({ district, total, places }) => (
                  <optgroup key={district} label={district}>
                    <option value={district}>{district} 전체 ({total})</option>
                    {places.map(([place, count]) => <option key={place} value={`${district} ${place}`}>{place} ({count})</option>)}
                  </optgroup>
                ))}
              </select>
            )}
          </header>

          <div className="dfind-scroll">
            {banner}
            {s.status === 'idle' && (
              <section className="dfind-guide" aria-label="연동 순서와 준비할 서류">
                <ol>
                  {CLAIM_STEPS.map(([name, text]) => <li key={name}><b>{name}</b><span>{text}</span></li>)}
                </ol>
                <h2>미리 준비해 주세요</h2>
                <ul>
                  {CLAIM_DOCS.map(([name, text]) => <li key={name}><Icon name="check" size={18} /><b>{name}</b><span>{text}</span></li>)}
                </ul>
              </section>
            )}
            {s.status === 'error' && (
              <div className="dfind-note" role="alert">
                <strong>가게 목록을 불러오지 못했어요</strong>
                <p>네트워크 연결을 확인하고 다시 시도해 주세요.</p>
                <Button variant="ghost" onClick={() => s.retry()}>다시 시도</Button>
              </div>
            )}
            {s.status === 'none' && (
              <p className="dfind-note">간판 이름과 등록된 이름이 다를 수 있어요. 도로 이름이나 동네로도 찾아보세요.</p>
            )}
            {s.list.length > 0 && (
              <ul className="dfind-list">
                {s.list.map((store) => {
                  const on = picked?.id === store.id
                  return (
                    <li key={store.id} ref={on ? pickedRow : null}>
                      <button type="button" aria-pressed={on} onClick={() => s.pick(on ? null : store.id)}>
                        <b>{store.store_name}</b>
                        <em>{store.biz_type}</em>
                        <span>{shortAddress(store.road_name || store.lot_num)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {s.rest > 0 && <Button variant="ghost" block onClick={s.more}>{s.rest.toLocaleString()}곳 더 보기</Button>}
          </div>

          <footer className="dfind-foot">
            찾는 가게가 없나요?
            <button type="button" onClick={onRegister}>새 가게로 등록하기</button>
          </footer>
        </section>

        <main className="dfind-map" aria-label="가게 위치">
          {noMap ? <p className="dfind-nomap">이 PC에서는 지도를 보여드릴 수 없어요. 왼쪽 목록에서 골라 주세요.</p> : (
            <Suspense fallback={null}>
              <StoreMap stores={mapStores} selectedId={picked?.id} fit fitKey={picked?.id ?? `${s.term}|${s.area}`} padding={MAP_PADDING}
                onOpen={(id) => s.pick(id)} onView={ignore}
                onSpot={() => toast.info('같은 자리에 가게가 여러 곳 있어요. 왼쪽 목록에서 골라 주세요.')}
                onUnavailable={() => setNoMap(true)} />
            </Suspense>
          )}
          {picked && (
            <div className="dfind-pick">
              <div>
                <strong>{picked.store_name}</strong>
                <p>{shortAddress(picked.road_name || picked.lot_num)}</p>
                <small>다음 화면에서 사업자등록번호와 등록증 사진을 내면 심사가 시작돼요.</small>
              </div>
              <Button size="lg" onClick={onClaim}>우리 가게가 맞아요</Button>
            </div>
          )}
        </main>
      </div>
    </MobileFrame>
  )
}
