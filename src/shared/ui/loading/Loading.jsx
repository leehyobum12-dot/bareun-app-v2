// shared/ui/loading/Loading.jsx — 기다리는 동안 보여 줄 화면
// 0.2초 안에 열리면 아무것도 보이지 않고, 그보다 걸리면 올 화면의 모양을, 오래 걸리면 안내와 '다시 시도'를 보여 준다.
import { useEffect, useState } from 'react'
import Button from '@/shared/ui/Button'
import { useMediaQuery, WIDE_SCREEN } from '@/shared/hooks/useMediaQuery'
import { tr } from '@/core/i18n'
import PageWaitDesktop from './desktop/PageWaitDesktop'
import PageWaitMobile from './mobile/PageWaitMobile'
import './loading.css'

const SLOW_MS = 4000
const STUCK_MS = 12000

/** 기다린 시간에 따라 바뀌는 안내. 화면 읽기 프로그램에는 처음부터 불러오는 중이라고 알린다.
 * 멈춘 요청은 다시 불러도 앞의 것을 기다리므로, '다시 시도'는 화면을 새로 연다 */
export function WaitNote() {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const timers = [setTimeout(() => setStep(1), SLOW_MS), setTimeout(() => setStep(2), STUCK_MS)]
    return () => timers.forEach(clearTimeout)
  }, [])
  return (
    <>
      <div role="status">
        {step === 0
          ? <span className="wait-say">{tr('불러오는 중이에요.')}</span>
          : <div className="wait-slow"><p>{step === 1 ? tr('조금 오래 걸리고 있어요. 잠시만 기다려 주세요.') : tr('인터넷이 느리거나 끊긴 것 같아요.')}</p></div>}
      </div>
      {step === 2 && <div className="wait-slow"><Button variant="ghost" size="sm" onClick={() => window.location.reload()}>{tr('다시 시도')}</Button></div>}
    </>
  )
}

/** 앱을 여는 동안. index.html의 첫 그림과 똑같아 이어져 보인다. 이미 다른 화면을 보던 중이면 늦게 나타난다 */
export function AppWait() {
  const [late] = useState(() => Boolean(document.querySelector('.frame')))
  return (
    <div className={late ? 'boot wait-late' : 'boot'}>
      <svg className="boot-bowl" width="72" height="72" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M4 21h40c0 10-6 17-13 20v3H17v-3C10 38 4 31 4 21z" fill="var(--brand-600)" />
        <path d="m16 29 6 6 11-11" fill="none" stroke="var(--on-color)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M17 14c-3-4 3-5 0-10M25 14c-3-4 3-5 0-10M33 14c-3-4 3-5 0-10" fill="none" stroke="var(--brand-600)" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <WaitNote />
    </div>
  )
}

const row = (i) => (
  <div key={i} className="wait-row">
    <span className="skeleton wait-dot" />
    <span className="wait-text"><span className="skeleton wait-line wait-line--title" /><span className="skeleton wait-line wait-line--long" /></span>
  </div>
)
const tile = (i) => <div key={i} className="wait-tile"><span className="skeleton wait-dot" /><span className="skeleton wait-line wait-line--long" /></div>
const day = (i) => <span key={i} className="skeleton wait-dot" />
const many = (n, draw) => Array.from({ length: n }, (_, i) => draw(i))
const SHAPES = {
  rows: () => many(5, row),
  tiles: () => <div className="wait-tiles">{many(9, tile)}</div>,
  month: () => <div className="wait-month">{many(35, day)}</div>,
  document: () => (
    <div className="wait-doc">
      <span className="skeleton wait-line wait-line--title" />
      {many(6, (i) => <span key={i} className={`skeleton wait-line ${i % 3 === 2 ? 'wait-line--short' : 'wait-line--long'}`} />)}
    </div>
  ),
}

/** 화면 안의 내용을 기다리는 칸. shape: rows(목록), tiles(도장), month(달력), document(안내 · 약관 글). 모르는 모양이면 목록으로 보인다 */
export function ListWait({ shape = 'rows', className = '' }) {
  return (
    <div className={className}>
      <section className="card" aria-hidden="true">{(SHAPES[shape] ?? SHAPES.rows)()}</section>
      <WaitNote />
    </div>
  )
}

/** 화면 코드를 받는 동안의 전체 화면. side: PC에서 왼쪽 메뉴가 있는 화면 */
export function PageWait({ shape = 'rows', side = false }) {
  const Page = useMediaQuery(WIDE_SCREEN) ? PageWaitDesktop : PageWaitMobile
  return <div className="wait-late"><Page side={side}><ListWait shape={shape} /></Page></div>
}
