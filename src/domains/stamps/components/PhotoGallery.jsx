// 밥 일기의 사진 모아 보기. 달마다 묶어 보여 주고, 누르면 크게 보면서 그날의 일기를 함께 읽는다
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { ListWait } from '@/shared/ui/loading/Loading'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { dayText } from '@/shared/utils/day'
import { menuName, storeName, tr } from '@/core/i18n'
import { usePhotoDiary, usePhotoUrls } from '../hooks/useDiary'
import { photoKinds, photoMonths } from '../lib/diary'
import './photoGallery.css'
import './desktop/photoGallery.desktop.css'

const altOf = ({ entry }) => tr('{day} {store}에서 찍은 사진', { day: dayText(entry.on), store: storeName(entry.store.store_name) })

function PhotoViewer({ shots, urls, at, onMove, onClose, onOpen }) {
  const ref = useRef(null)
  useModalA11y(ref, onClose, { initialFocusRef: ref })
  const shot = shots[at]
  const { entry } = shot
  const move = (n) => { if (shots[at + n]) onMove(at + n) }
  return createPortal(
    <div className="pg-view" ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={altOf(shot)}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1) }}>
      <div className="pg-bar">
        <span>{at + 1} / {shots.length}</span>
        <button type="button" onClick={onClose} aria-label={tr('닫기')}><Icon name="close" size={24} /></button>
      </div>
      <div className="pg-stage">
        <img src={urls?.[shot.path]} alt={altOf(shot)} />
        <button type="button" className="pg-prev" disabled={at === 0} onClick={() => move(-1)} aria-label={tr('이전 사진')}><Icon name="arrow-left" size={24} /></button>
        <button type="button" className="pg-next" disabled={at === shots.length - 1} onClick={() => move(1)} aria-label={tr('다음 사진')}><Icon name="arrow-right" size={24} /></button>
      </div>
      <div className="pg-about">
        <p><strong>{storeName(entry.store.store_name)}</strong><small>{dayText(entry.on, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' })}</small></p>
        {entry.menus.length > 0 && <p>{entry.menus.map(({ name }) => menuName(name)).join(' · ')}</p>}
        {entry.memo && <p>{entry.memo}</p>}
        <button type="button" onClick={() => onOpen(entry)}>{tr('이날의 일기 열기')}</button>
      </div>
    </div>,
    document.body,
  )
}

export default function PhotoGallery({ onOpen }) {
  const { data, isError, refetch } = usePhotoDiary()
  const [at, setAt] = useState(null) // 크게 보는 사진의 차례
  const [kind, setKind] = useState(null) // null이면 전체
  const months = photoMonths(data ?? [], kind)
  const shots = months.flatMap((m) => m.shots)
  const { data: urls } = usePhotoUrls((data ?? []).flatMap((entry) => entry.photos))

  if (isError && !data) return <EmptyState title={tr('기록을 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
  if (!data) return <ListWait shape="tiles" className="di-load" />
  if (!data.length) return <EmptyState title={tr('아직 사진이 없어요')} description={tr('일기를 쓸 때 가족, 친구와 찍은 사진이나 맛있던 메뉴 사진을 넣으면 여기에 모여요.')} />
  return (
    <div className="pg">
      <div className="pg-kinds" role="group" aria-label={tr('사진 종류')}>
        {[{ key: null, name: tr('전체') }, ...photoKinds()].map(({ key, name }) => (
          <button key={name} type="button" className={`chip ${kind === key ? 'on' : ''}`} aria-pressed={kind === key} onClick={() => setKind(key)}>{name}</button>
        ))}
      </div>
      {!shots.length && <p className="pg-none">{tr('이 종류의 사진은 아직 없어요.')}</p>}
      {months.map(({ month, shots: list }) => (
        <section key={month}>
          <h2>{dayText(`${month}-01`, { year: 'numeric', month: 'long' })} <small>{tr('{n}장', { n: list.length })}</small></h2>
          <ul>
            {list.map((shot) => (
              <li key={shot.path}><button type="button" onClick={() => setAt(shots.indexOf(shot))}>{urls?.[shot.path] && <img src={urls[shot.path]} alt={altOf(shot)} loading="lazy" decoding="async" />}</button></li>
            ))}
          </ul>
        </section>
      ))}
      <p className="di-wait">{tr('사진은 나만 볼 수 있어요.')}</p>
      {shots[at] && <PhotoViewer shots={shots} urls={urls} at={at} onMove={setAt} onClose={() => setAt(null)} onOpen={(entry) => { setAt(null); onOpen(entry) }} />}
    </div>
  )
}
