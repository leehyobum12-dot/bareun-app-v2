// 가게 상세를 받는 동안 먼저 여는 창. 누른 것이 받아들여졌다고 바로 알려 준다
import { useRef } from 'react'
import Icon from '@/shared/ui/Icon'
import { WaitNote } from '@/shared/ui/loading/Loading'
import { useMediaQuery, WIDE_SCREEN } from '@/shared/hooks/useMediaQuery'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { useSlideSheet } from '@/shared/hooks/useSlideSheet'
import { tr } from '@/core/i18n'
import DetailWaitDesktop from './desktop/DetailWaitDesktop'
import DetailWaitMobile from './mobile/DetailWaitMobile'

export default function DetailWait({ onClose }) {
  const [show, close] = useSlideSheet(onClose)
  const wide = useMediaQuery(WIDE_SCREEN)
  const cardRef = useRef(null)
  useModalA11y(cardRef, close, { visible: show })
  const View = wide ? DetailWaitDesktop : DetailWaitMobile
  return (
    <div className={`dir-overlay rd-overlay ${show ? 'open' : ''}`} onClick={wide ? undefined : close}>
      <div className="dir-card rd-card" ref={cardRef} role="dialog" aria-modal="true" aria-label={tr('가게 정보')} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <View close={<button type="button" className="dir-close rd-close" onClick={close} aria-label={tr('닫기')}><Icon name="close" size={22} /></button>} />
        <WaitNote />
      </div>
    </div>
  )
}
