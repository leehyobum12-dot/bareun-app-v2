// src/domains/owner/components/mobile/StoreSearchMobile.jsx — 핸드폰의 우리 가게 찾기 (PC는 desktop/StoreSearchDesktop)
import { useEffect, useRef } from 'react'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { shortAddress } from '../../lib/storeSearch'
import './search.mobile.css'

export default function StoreSearchMobile({ search: s, banner, onBack, onClaim, onRegister }) {
  const pickedRow = useRef(null)
  // 서류 화면에서 돌아오면 고른 가게로 간다. 화면이 바뀔 때 맨 위로 올리는 일(OwnerDashboard)이 끝난 뒤에 한다
  useEffect(() => {
    const frame = requestAnimationFrame(() => pickedRow.current?.scrollIntoView({ block: 'center' }))
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <MobileFrame>
      <div className="mfind">
        <header className="mfind-head">
          <button type="button" className="mfind-back" onClick={onBack} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>
          <h1>우리 가게 찾기</h1>
        </header>
        {banner}
        <form className="mfind-form" role="search" onSubmit={s.search}>
          <input type="search" enterKeyHint="search" value={s.text} onChange={(e) => s.setText(e.target.value)}
            placeholder="가게 이름이나 주소" aria-label="가게 이름이나 주소" />
          <button type="submit" aria-label="검색"><Icon name="search" size={22} /></button>
        </form>

        <main className="mfind-main">
          <p className="mfind-count" role="status">
            {s.status === 'idle' && '이름 일부나 도로 이름만 써도 돼요. 띄어쓰기는 상관없어요.'}
            {s.status === 'loading' && '가게를 찾는 중이에요…'}
            {s.status === 'found' && <><b>{s.total.toLocaleString()}곳</b>을 찾았어요. 우리 가게를 눌러 주세요.</>}
            {s.status === 'similar' && <>‘{s.term}’ 검색 결과가 없어요. <b>혹시 이 가게인가요?</b></>}
          </p>

          {s.status === 'error' && (
            <div className="mfind-note" role="alert">
              <strong>가게 목록을 불러오지 못했어요</strong>
              <p>네트워크 연결을 확인하고 다시 시도해 주세요.</p>
              <Button variant="ghost" onClick={() => s.retry()}>다시 시도</Button>
            </div>
          )}
          {s.status === 'none' && (
            <div className="mfind-note" role="status">
              <strong>‘{s.term}’ 검색 결과가 없어요</strong>
              <p>간판 이름과 등록된 이름이 다를 수 있어요. 도로 이름이나 동네로도 찾아보세요.</p>
            </div>
          )}

          {s.list.length > 0 && (
            <ul className="mfind-list">
              {s.list.map((store) => (
                <li key={store.id} ref={s.picked?.id === store.id ? pickedRow : null}>
                  <button type="button" aria-pressed={s.picked?.id === store.id} onClick={() => s.pick(store.id)}>
                    <span className="mfind-text">
                      <b>{store.store_name}</b>
                      <span>{shortAddress(store.road_name || store.lot_num)}</span>
                    </span>
                    <Icon name={s.picked?.id === store.id ? 'check' : 'chevron-right'} size={20} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {s.rest > 0 && <Button variant="ghost" block onClick={s.more}>{s.rest.toLocaleString()}곳 더 보기</Button>}

          {['found', 'similar', 'none'].includes(s.status) && (
            <p className="mfind-new">
              {s.status === 'none' ? '다시 찾아봐도 없나요?' : '여기에 없나요?'}
              <button type="button" onClick={onRegister}>새 가게로 등록하기</button>
            </p>
          )}
        </main>

        {s.picked && (
          <div className="mfind-bar">
            <p><b>{s.picked.store_name}</b><span>서류를 내야 연동이 끝나요</span></p>
            <Button block onClick={onClaim}>우리 가게가 맞아요</Button>
          </div>
        )}
      </div>
    </MobileFrame>
  )
}
