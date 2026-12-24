// shared/ui/SponsorSlot.jsx — 광고 한 칸
import { useEffect, useRef, useState } from 'react'
import { loadSponsor } from '@/core/lib/sponsor'
import { SPONSOR_CLIENT, SPONSOR_PREVIEW } from '@/core/config/env'
import { tr } from '@/core/i18n'

const GIVE_UP = 8000 // 광고 차단기가 빈 코드로 바꿔치기하면 아무 응답이 없다 (ms)

/**
 * - 화면 가까이 왔을 때만 불러와 첫 화면 속도에 영향이 없다
 * - 들어올 높이를 미리 비워 두어 읽던 목록이 밀리지 않는다
 * - 채울 광고가 없거나 차단되면 자리째 사라진다
 */
export default function SponsorSlot({ slot, className = '' }) {
  const boxRef = useRef(null)
  const insRef = useRef(null)
  const [state, setState] = useState('idle') // idle → ready(광고 코드 준비됨) → empty(보여 줄 광고 없음)

  useEffect(() => {
    if (SPONSOR_PREVIEW) return
    let gone = false
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      near.disconnect()
      loadSponsor().then(
        () => { if (!gone) setState('ready') },
        () => { if (!gone) setState('empty') },
      )
    }, { rootMargin: '300px' })
    near.observe(boxRef.current)
    return () => { gone = true; near.disconnect() }
  }, [])

  // push()는 화면에서 아직 비어 있는 첫 <ins>를 채운다. 가까이 온 자리에만 <ins>를 그려야
  // 상세 광고를 부를 때 뒤에 깔린 목록 자리가 대신 채워지지 않는다
  useEffect(() => {
    if (state !== 'ready') return
    const ins = insRef.current
    const timer = setTimeout(() => setState('empty'), GIVE_UP)
    const status = new MutationObserver(() => {
      if (!ins.dataset.adStatus) return
      clearTimeout(timer)
      if (ins.dataset.adStatus === 'unfilled') setState('empty')
    })
    status.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] })
    try {
      window.adsbygoogle.push({})
    } catch (error) {
      console.warn('[sponsor] 광고를 요청하지 못했습니다.', error)
      setState('empty')
    }
    return () => { clearTimeout(timer); status.disconnect() }
  }, [state])

  if (state === 'empty') return null

  return (
    <aside ref={boxRef} className={`sponsor-slot ${className}`} aria-label={tr('광고')}>
      <span className="sponsor-slot-label">{tr('광고')}</span>
      {SPONSOR_PREVIEW ? (
        <div className="sponsor-slot-preview">{tr('광고가 들어갈 자리예요')}</div>
      ) : state === 'idle' ? (
        <div className="sponsor-slot-wait" />
      ) : (
        <ins ref={insRef} className="adsbygoogle" style={{ display: 'block' }}
          data-ad-client={SPONSOR_CLIENT} data-ad-slot={slot}
          data-ad-format="rectangle" data-full-width-responsive="false" />
      )}
    </aside>
  )
}
