// 다녀온 날의 일기를 적는 창. 가게 상세에서 '다녀왔어요'를 누른 뒤와 밥 일기에서 연다.
// 아는 것(날짜, 식당, 메뉴와 가격)은 먼저 채워 두고, 마지막에 자유롭게 한 줄을 적는다
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Button from '@/shared/ui/Button'
import Dish from '@/shared/ui/Dish'
import StorePhoto from '@/domains/restaurant/components/StorePhoto'
import { useStoreBoard } from '@/domains/restaurant/hooks/useStoreBoard'
import { useMediaQuery, WIDE_SCREEN } from '@/shared/hooks/useMediaQuery'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { useToast } from '@/shared/ui/ToastProvider'
import { districtOf } from '@/shared/constants/region'
import { dayText } from '@/shared/utils/day'
import { placeName, storeName, tr } from '@/core/i18n'
import { useWriteDiary } from '../hooks/useDiary'
import { feelings, MEMO_MAX, menuRows, photoKind, readMenus } from '../lib/diary'
import MenuPicker from './MenuPicker'
import PhotoPicker from './PhotoPicker'
import Seal from './mobile/Seal'
import './diary.css'
import './diaryForm.css'
import './desktop/diary.desktop.css'

export default function DiarySheet({ entry, onClose, onRemove }) {
  const { store } = entry
  const saved = entry.photos ?? []
  const [feeling, setFeeling] = useState(entry.feeling ?? null)
  const [memo, setMemo] = useState(entry.memo ?? '')
  const [rows, setRows] = useState(() => menuRows(entry.menus))
  const [photos, setPhotos] = useState(() => saved.map((path) => ({ path, kind: photoKind(path) })))
  const facts = useStoreBoard(store.id)?.facts
  const toast = useToast()
  const write = useWriteDiary(onClose)
  const cardRef = useRef(null)
  const wide = useMediaQuery(WIDE_SCREEN)
  const { menus, missing } = readMenus(rows)
  const removed = saved.filter((path) => !photos.some((photo) => photo.path === path))
  const changed = feeling !== (entry.feeling ?? null) || memo.trim() !== (entry.memo ?? '') || removed.length > 0 || photos.some((photo) => photo.blob)
    || JSON.stringify(menus) !== JSON.stringify(readMenus(menuRows(entry.menus)).menus)
  // 사진을 올리는 도중에 닫으면 일부만 남으므로 끝날 때까지 기다린다
  const close = () => { if (!write.isPending) onClose() }
  useModalA11y(cardRef, close, { initialFocusRef: cardRef })

  const submit = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!changed || write.isPending) return
    if (missing) toast.error(tr('가격만 적은 줄에 메뉴 이름을 적어 주세요.'))
    else write.mutate({ id: entry.id, feeling, memo, menus, photos, removed })
  }

  // 가게 상세 창 안에서 열려도 화면 전체를 덮게 body에 그린다. 누름이 상세 창까지 올라가 닫히지 않게 막는다
  return createPortal(
    <div className="confirm-overlay" onClick={(e) => { e.stopPropagation(); if (!changed) close() }}>
      <form className="di-sheet" ref={cardRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="di-sheet-title" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        {entry.seal && !wide && <Seal className="seal-press" {...entry.seal} />}
        <h2 id="di-sheet-title">{tr('밥은 어땠어요?')}</h2>
        {/* 창 아래의 단추를 가리지 않게 도장 소식은 알림 대신 여기에 적는다 */}
        {entry.news && <p className="di-news" role="status">{entry.news}</p>}

        {/* 휴대폰은 위에서 아래로 한 줄, PC는 왼쪽에 아는 것과 메뉴, 오른쪽에 사진과 느낌을 나란히 둔다 */}
        <div className="df-cols">
          <div>
            <dl className="df-known">
              <div><dt>{tr('날짜')}</dt><dd>{dayText(entry.on, { month: 'long', day: 'numeric', weekday: 'long' })}</dd></div>
              <div><dt>{tr('식당')}</dt><dd><Dish store={store} /><span><strong>{storeName(store.store_name)}</strong><small>{placeName(districtOf(store), store.emd)}</small></span></dd></div>
            </dl>
            <StorePhoto name={storeName(store.store_name)} facts={facts} />

            <MenuPicker store={store} facts={facts} rows={rows} onChange={setRows} />
          </div>
          <div>
            <PhotoPicker photos={photos} saved={saved} onChange={setPhotos} />

            <section className="df-part" aria-labelledby="df-feel">
              <h3 id="df-feel">{tr('느낌')}</h3>
              <div className="di-feel" role="group" aria-labelledby="df-feel">
                {feelings().map(([key, label]) => (
                  <button key={key} type="button" className={`chip ${feeling === key ? 'on' : ''}`} aria-pressed={feeling === key} onClick={() => setFeeling(feeling === key ? null : key)}>{label}</button>
                ))}
              </div>
            </section>
            <label htmlFor="di-memo">{tr('한 줄 남기기')} <small>{tr('안 써도 괜찮아요')}</small></label>
            <textarea id="di-memo" className="textarea" rows={2} maxLength={MEMO_MAX} value={memo} onChange={(e) => setMemo(e.target.value)} aria-describedby="di-memo-note" />
            <p className="di-note"><span id="di-memo-note">{tr('나만 볼 수 있어요. 건강 정보나 다른 사람의 이름은 적지 마세요.')}</span><b>{memo.length}/{MEMO_MAX}</b></p>
            {onRemove && <button type="button" className="di-remove" disabled={write.isPending} onClick={onRemove}>{tr('이 기록 지우기')}</button>}
          </div>
        </div>
        <div className="di-actions">
          <Button type="button" variant="soft" disabled={write.isPending} onClick={close}>{onRemove ? tr('닫기') : tr('나중에')}</Button>
          <Button type="submit" disabled={!changed || write.isPending}>{write.isPending ? tr('남기는 중') : tr('일기에 남기기')}</Button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
