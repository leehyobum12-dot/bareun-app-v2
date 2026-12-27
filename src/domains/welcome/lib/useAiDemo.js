// AI 대화 소개의 순서: 질문을 적고(type) → 보내고 음식을 둘러보고(search) → 세 가지를 상에 올린다(done)
// 화면에 들어오면 한 번 움직이고 멈춘다. 전체가 5초를 넘지 않게 한다
import { useCallback, useEffect, useRef, useState } from 'react'
import { tr } from '@/core/i18n'

const TYPE_MS = 1100
const SEND_MS = 350
const SEARCH_MS = 1700

/** picks는 음식 그림과 메뉴 이름. 실제 식당으로 오해하지 않게 가게 이름은 쓰지 않는다 */
const examples = () => [
  { label: tr('부모님 모시고'), question: tr('부모님과 갈 한식집 추천해 줘'), answer: tr('함께 나눠 드시기 좋은 한식으로 골랐어요.'),
    picks: [['soup', '버섯전골'], ['fish', '갈치조림'], ['rice', '비빔밥']] },
  { label: tr('혼자 간단히'), question: tr('혼자 간단히 먹을 곳 있어?'), answer: tr('혼자 드시기 좋은 한 그릇 메뉴로 골랐어요.'),
    picks: [['noodle', '고기국수'], ['rice', '비빔밥'], ['soup', '순두부찌개']] },
  { label: tr('덜 짠 국물 요리'), question: tr('덜 짠 국물 요리 먹고 싶어'), answer: tr('나트륨 줄이기 실천음식점부터 찾아봤어요.'),
    picks: [['soup', '두부전골'], ['noodle', '칼국수'], ['porridge', '전복죽']] },
]

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function useAiDemo() {
  const [now, setNow] = useState({ index: 0, phase: 'idle', typed: 0 })
  const timers = useRef([])
  const stage = useRef(null)
  const list = examples()

  const stop = () => timers.current.splice(0).forEach(clearTimeout)
  const play = useCallback((index) => {
    stop()
    if (calm()) return setNow({ index, phase: 'done', typed: 0 })
    const { length } = [...examples()[index].question]
    const later = (ms, next) => timers.current.push(setTimeout(() => setNow({ index, ...next }), ms))
    setNow({ index, phase: 'type', typed: 0 })
    for (let i = 1; i <= length; i += 1) later((TYPE_MS * i) / length, { phase: 'type', typed: i })
    later(TYPE_MS + SEND_MS, { phase: 'search', typed: 0 })
    later(TYPE_MS + SEND_MS + SEARCH_MS, { phase: 'done', typed: 0 })
  }, [])

  // 보이기 시작할 때 첫 질문을 보여 준다
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      seen.disconnect()
      play(0)
    }, { threshold: 0.4 })
    seen.observe(stage.current)
    return () => { seen.disconnect(); stop() }
  }, [play])

  return { ...now, examples: list, example: list[now.index], play, stage }
}
