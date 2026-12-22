// shared/hooks/useMediaQuery.js — 화면 크기에 따라 구성 자체가 달라질 때 쓴다 (모양만 다르면 CSS로 충분)
import { useSyncExternalStore } from 'react'

/** 목록과 지도를 나란히 놓을 수 있는 폭. Home.css·components.css의 1024px과 같은 값 */
export const WIDE_SCREEN = '(min-width: 1024px)'

export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(query)
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}
