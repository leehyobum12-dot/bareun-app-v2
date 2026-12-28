// 밥 일기 (/diary): 다녀온 날을 달력과 날짜 순서의 목록으로 보여 준다. 메뉴, 사진, 느낌, 한 줄은 회원이 적고 싶을 때만 적는다.
// /diary?view=photos는 올린 사진만 모아 보여 준다
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import MobileFrame from '@/shared/ui/MobileFrame'
import { ListWait } from '@/shared/ui/loading/Loading'
import EmptyState from '@/shared/ui/EmptyState'
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { districtOf } from '@/shared/constants/region'
import { dayText } from '@/shared/utils/day'
import { isTranslated, locale, menuName, placeName, rich, storeName, tr } from '@/core/i18n'
import DiarySheet from '../components/DiarySheet'
import PhotoGallery from '../components/PhotoGallery'
import { useDiary, usePhotoUrls } from '../hooks/useDiary'
import { useStamps } from '../hooks/useStamps'
import { addMonths, feelings, monthCells, nthText } from '../lib/diary'
import '../components/diary.css'
import '../components/diaryForm.css'
import '../components/desktop/diary.desktop.css'

const WEEK = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07'] // 일요일부터

function Calendar({ month, today, oldest, entries, onMonth }) {
  const byDay = Object.groupBy ? Object.groupBy(entries, (e) => e.on) : entries.reduce((all, e) => ({ ...all, [e.on]: [...(all[e.on] ?? []), e] }), {})
  const fresh = entries.filter((e) => e.nth === 1).length
  const go = (day) => {
    const row = document.getElementById(`day-${day}`)
    row?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' })
    row?.focus({ preventScroll: true })
  }
  return (
    <section className="card di-cal">
      <div className="di-month">
        <button type="button" disabled={month <= oldest.slice(0, 7)} onClick={() => onMonth(addMonths(month, -1))} aria-label={tr('이전 달')}><Icon name="arrow-left" size={20} /></button>
        <h2 aria-live="polite">{dayText(`${month}-01`, { year: 'numeric', month: 'long' })}</h2>
        <button type="button" disabled={month >= today.slice(0, 7)} onClick={() => onMonth(addMonths(month, 1))} aria-label={tr('다음 달')}><Icon name="arrow-right" size={20} /></button>
      </div>
      <ol className="di-week" aria-hidden="true">{WEEK.map((day) => <li key={day}>{dayText(day, { weekday: 'short' })}</li>)}</ol>
      <ol className="di-days">
        {monthCells(month).map((day, i) => {
          if (!day) return <li key={`blank-${i}`} aria-hidden="true" />
          const visits = byDay[day]
          const no = Number(day.slice(8))
          return (
            <li key={day} className={day === today ? 'now' : day > today ? 'later' : ''} aria-current={day === today ? 'date' : undefined}>
              {visits
                ? <button type="button" onClick={() => go(day)} aria-label={tr('{day}, 다녀온 곳 {n}곳', { day: dayText(day), n: visits.length })}><Dish store={visits[0].store} /><b>{no}</b></button>
                : no}
            </li>
          )
        })}
      </ol>
      <p>{entries.length ? rich('<b>{n}번</b> 다녀왔고, 처음 간 식당은 <b>{fresh}곳</b>이에요.', { n: entries.length, fresh }) : tr('이달에는 다녀온 기록이 없어요.')}</p>
    </section>
  )
}

function Entry({ entry, first, urls, onOpen, onWrite }) {
  const { store, feeling, memo } = entry
  const menus = entry.menus ?? []
  const photos = entry.photos ?? []
  const feel = feelings().find(([key]) => key === feeling)?.[1]
  const place = placeName(districtOf(store), store.emd)
  const text = (
    <>
      <Dish store={store} />
      <span>
        <strong>{storeName(store.store_name)}</strong>
        <small>{store.shown ? place : tr('{note} · 지금은 볼 수 없는 식당', { note: place })}</small>
        <em>{nthText(entry.nth)}</em>
      </span>
    </>
  )
  return (
    <li>
      {first && <h3 id={`day-${entry.on}`} tabIndex={-1} aria-label={dayText(entry.on, { month: 'long', day: 'numeric', weekday: 'long' })}><b>{Number(entry.on.slice(8))}</b><small>{dayText(entry.on, { weekday: isTranslated() ? 'short' : 'long' })}</small></h3>}
      <article className="card">
        {store.shown ? <button type="button" className="di-store" onClick={() => onOpen(store.id)}>{text}</button> : <div className="di-store di-gone">{text}</div>}
        {photos.length > 0 && <div className="di-shots">{photos.map((path) => <img key={path} src={urls?.[path]} alt={tr('일기에 올린 사진')} loading="lazy" decoding="async" />)}</div>}
        <button type="button" className={feel || memo || menus.length ? 'di-memo' : 'di-write'} onClick={() => onWrite(entry)}>
          {feel || memo || menus.length
            ? (
              <>
                {menus.length > 0 && <ul>{menus.map(({ name, price }, i) => <li key={i}><span>{menuName(name)}</span>{price && <b>{tr('{price}원', { price: price.toLocaleString(locale()) })}</b>}</li>)}</ul>}
                {memo && <span>{memo}</span>}{feel && <small>{feel}</small>}<i className="sr-only">{tr('고치기')}</i>
              </>
            )
            : photos.length ? tr('일기 고치기') : tr('일기 쓰기')}
        </button>
      </article>
    </li>
  )
}

export default function Diary() {
  const navigate = useNavigate()
  const confirm = useConfirm()
  const [month, setMonth] = useState(null) // null이면 이번 달
  const [writing, setWriting] = useState(null)
  const { data, isError, refetch, isPlaceholderData } = useDiary(month ? `${month}-01` : undefined)
  const { removeVisit } = useStamps()
  const [params, setParams] = useSearchParams()
  const gallery = params.get('view') === 'photos'
  const { data: urls } = usePhotoUrls((data?.entries ?? []).flatMap((e) => e.photos ?? []))
  const shown = month ?? data?.today.slice(0, 7)

  const remove = async () => {
    const { id } = writing
    setWriting(null)
    if (await confirm(tr('이 기록을 지울까요?\n일기에 적은 글과 사진도 함께 지워지고, 도장과 등급이 줄어들 수 있어요.'), { danger: true, confirmLabel: tr('지우기') })) removeVisit(id)
  }

  return (
    <MobileFrame as="main" wide>
      <div className="di">
        <div className="di-top">
          <button className="ow-back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/mypage'))} aria-label={tr('뒤로')}><Icon name="arrow-left" size={24} /></button>
          <h1>{tr('밥 일기')}</h1>
        </div>

        {data?.oldest && (
          <div className="di-tabs">
            {[[false, tr('달력')], [true, tr('사진 모아 보기')]].map(([photos, label]) => (
              <button key={label} type="button" className={`chip ${gallery === photos ? 'on' : ''}`} aria-pressed={gallery === photos} onClick={() => setParams(photos ? { view: 'photos' } : {}, { replace: true })}>{label}</button>
            ))}
          </div>
        )}

        {isError && (!data || isPlaceholderData) ? (
          <EmptyState title={tr('기록을 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
        ) : !data ? (
          <ListWait shape="month" className="di-load" />
        ) : !data.oldest ? (
          <EmptyState title={tr('첫 일기를 기다리고 있어요')} description={tr('식당에 다녀온 뒤 가게 상세에서 ‘다녀왔어요’를 누르면 그날의 일기가 생겨요.')} actionLabel={tr('새 식당 찾아보기')} onAction={() => navigate('/')} />
        ) : gallery ? (
          <PhotoGallery onOpen={setWriting} />
        ) : (
          <>
            <div className="di-book">
              {/* 달을 넘기는 동안 앞 달의 기록이 새 달의 칸에 섞이지 않게 비워 둔다 */}
              <Calendar month={shown} today={data.today} oldest={data.oldest} entries={isPlaceholderData ? [] : data.entries} onMonth={setMonth} />
              {isPlaceholderData ? <ListWait className="di-load" /> : (
                <ol className="di-list">
                  {data.entries.map((e, i) => <Entry key={e.id} entry={e} first={data.entries[i - 1]?.on !== e.on} urls={urls} onOpen={(id) => navigate(`/r/${id}`, { state: { fromApp: true } })} onWrite={setWriting} />)}
                </ol>
              )}
            </div>
            <p className="di-wait">{tr('일기는 나만 볼 수 있어요. 그림은 식당의 대표 메뉴나 업종에 맞춰 골랐어요.')}</p>
          </>
        )}
      </div>
      {writing && <DiarySheet entry={writing} onClose={() => setWriting(null)} onRemove={remove} />}
    </MobileFrame>
  )
}
