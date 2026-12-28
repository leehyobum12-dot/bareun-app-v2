// shared/hooks/useSlideSheet.js — 아래에서 올라오는 창의 열림·닫힘 애니메이션
import { useCallback, useEffect, useRef, useState } from 'react'

const CLOSE_MS = 280 // tokens.css의 --dur-slow와 같게 둔다

/*
 * - 처음 그려진 다음 프레임에 show=true → 슬라이드업 재생
 * - opened: 이미 열려 있던 창을 이어받으면 처음부터 올라와 있다
 * - close(): 내려가는 애니메이션이 끝난 뒤 onClose를 한 번만 부른다
 * - 닫히는 도중 휴대폰 뒤로가기로 창이 먼저 사라지면 예약된 onClose를 취소한다
 *   (취소하지 않으면 뒤로가기가 두 번 실행되어 이전 화면까지 나가 버린다)
 */
export function useSlideSheet(onClose, opened = false) {
  const [show, setShow] = useState(opened)
  const timer = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const frame = requestAnimationFrame(() => setShow(true))
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer.current)
      timer.current = null
    }
  }, [])

  const close = useCallback(() => {
    if (timer.current) return
    setShow(false)
    timer.current = setTimeout(() => onCloseRef.current(), CLOSE_MS)
  }, [])

  return [show, close]
}
