// 음식을 차례로 켜며 돌리다가 하나에서 멈춘다
import { useCallback, useEffect, useRef, useState } from 'react'
import { hopTime, spinPath } from '../lib/menu'

/** lit: 지금 켜진 음식(돌리지 않으면 null), spin(음식들): 멈추면 onDone(나온 음식)을 부른다 */
export function useSpin(onDone) {
  const [lit, setLit] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const spin = useCallback((dishes) => {
    const path = spinPath(dishes)
    // 움직임을 줄인 기기에서는 돌리지 않고 바로 알려 준다
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { onDone(path.at(-1)); return }
    clearTimeout(timer.current)
    const hop = (i) => {
      if (i === path.length) { setLit(null); onDone(path.at(-1)); return }
      setLit(path[i])
      timer.current = setTimeout(() => hop(i + 1), hopTime(i))
    }
    hop(0)
  }, [onDone])

  return { lit, spin }
}
