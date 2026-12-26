// shared/ui/ConfirmProvider.jsx — window.confirm()을 대신하는 앱 안 확인창 (앱 전체에서 이 파일 하나만 씁니다)
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import Button from './Button'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { tr } from '@/core/i18n'

const ConfirmContext = createContext(null)

/*
 * 쓰는 법
 *   const confirm = useConfirm()
 *   if (!(await confirm(message, { danger: true, confirmLabel: label }))) return
 *   (손님 화면의 message와 label은 tr()로 감싸 영어 화면에서도 번역되게 한다)
 *
 * - 첫 줄은 제목, 나머지 줄은 설명으로 보인다. window.confirm에 넘기던 글을 그대로 넘겨도 된다
 * - 취소, 바깥 누름, Esc는 모두 false. 처음 초점은 취소에 둬서 Enter를 잘못 눌러도 지워지지 않는다
 * - 휴대폰은 아래에서 올라오는 시트, 넓은 화면(1024px 이상)은 가운데 창. 모양은 components.css가 정한다
 * - 창이 열린 채 다른 확인을 부르면 앞의 것은 취소로 끝난다
 */
export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null)
  const pending = useRef(null)

  const confirm = useCallback((message, options = {}) => new Promise((resolve) => {
    pending.current?.(false)
    pending.current = resolve
    setRequest({ message: String(message), ...options })
  }), [])

  const answer = useCallback((ok) => {
    pending.current?.(ok)
    pending.current = null
    setRequest(null)
  }, [])

  // 확인창이 떠 있는 동안 화면이 사라지면(다른 화면으로 이동) 기다리던 쪽을 취소로 풀어 준다
  useEffect(() => () => pending.current?.(false), [])

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && <ConfirmDialog request={request} onAnswer={answer} />}
    </ConfirmContext.Provider>
  )
}

function ConfirmDialog({ request, onAnswer }) {
  const { message, danger = false, confirmLabel, cancelLabel } = request
  const [title, ...rest] = message.split('\n')
  const description = rest.join('\n').trim()
  const cardRef = useRef(null)
  const cancelRef = useRef(null)
  const titleId = useId()
  const descId = useId()
  useModalA11y(cardRef, () => onAnswer(false), { initialFocusRef: cancelRef })

  return (
    <div className="confirm-overlay" onClick={() => onAnswer(false)}>
      <div
        ref={cardRef}
        className="confirm-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId}>{title}</h2>
        {description && <p id={descId}>{description}</p>}
        <div className="confirm-actions">
          {/* Button은 ref를 넘기지 않아(React 18) 처음 초점을 줄 취소만 button으로 둔다 */}
          <button type="button" ref={cancelRef} className="btn btn-soft" onClick={() => onAnswer(false)}>{cancelLabel ?? tr('취소')}</button>
          <Button type="button" variant={danger ? 'danger' : 'primary'} onClick={() => onAnswer(true)}>{confirmLabel ?? tr('확인')}</Button>
        </div>
      </div>
    </div>
  )
}

export const useConfirm = () => useContext(ConfirmContext)
