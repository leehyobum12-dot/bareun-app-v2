import { useEffect, useRef } from 'react'

/** 화면에 처음 들어올 때 한 번 알린다. 돌려받은 ref를 지켜볼 곳에 단다 */
export function useFirstView(onView, threshold = 0.4) {
  const ref = useRef(null)
  const latest = useRef(onView)
  useEffect(() => { latest.current = onView })
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      seen.disconnect()
      latest.current()
    }, { threshold, rootMargin: '0px 0px -20%' }) // 핸드폰 화면 아래에 붙어 있는 단추에 가린 부분은 보이는 것으로 치지 않는다
    seen.observe(ref.current)
    return () => seen.disconnect()
  }, [threshold])
  return ref
}
