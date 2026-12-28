// AI 대화 소개의 순서: 질문을 적고(type) → 보내고 음식을 둘러보고(search) → 세 가지를 상에 올린다(done)
// 화면에 들어오면 한 번 움직이고 멈춘다. 전체가 5초를 넘지 않게 한다
import { useCallback, useEffect, useRef, useState } from 'react'
import { tr } from '@/core/i18n'
import { useFirstView } from './useFirstView'

const TYPE_MS = 1100
const SEND_MS = 350
const SEARCH_MS = 1700

/**
 * 질문마다 앱의 다른 특징을 보여 준다. scene은 AiStage가 그리는 그림의 이름, point는 그 특징 한 줄.
 * 세 가지 모두 실제 대화(supabase/functions/ai-chat)가 하는 일이다. picks는 음식 그림과 메뉴 이름이고,
 * 실제 식당으로 오해하지 않게 가게 이름은 쓰지 않는다
 */
const examples = () => [
  { scene: 'table', label: tr('부모님 모시고'), question: tr('부모님과 갈 한식집 추천해 줘'), answer: tr('함께 나눠 드시기 좋은 한식으로 골랐어요.'),
    point: tr('누구와 먹는지 적으면 어울리는 메뉴로 골라요.'), picks: [['soup', '버섯전골'], ['fish', '갈치조림'], ['rice', '비빔밥']] },
  { scene: 'map', label: tr('동네를 정해서'), question: tr('전주에서 혼자 먹을 곳 있어?'), answer: tr('전주에서 혼자 드시기 좋은 메뉴로 골랐어요.'),
    point: tr('질문에 동네를 적으면 그 동네에서 찾아요.'), area: '전주시', picks: [['rice', '비빔밥'], ['soup', '콩나물국밥'], ['noodle', '칼국수']] },
  { scene: 'certs', label: tr('덜 짠 국물 요리'), question: tr('덜 짠 국물 요리 먹고 싶어'), answer: tr('나트륨 줄이기 실천음식점부터 찾아봤어요.'),
    point: tr('어떤 인증을 받은 곳인지 함께 알려 드려요.'), cert: '나트륨 줄이기 실천음식점', picks: [['soup', '두부전골'], ['noodle', '칼국수'], ['porridge', '전복죽']] },
]

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function useAiDemo() {
  const [now, setNow] = useState({ index: 0, phase: 'idle', typed: 0 })
  const timers = useRef([])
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

  const stage = useFirstView(() => play(0)) // 보이기 시작할 때 첫 질문을 보여 준다
  useEffect(() => stop, [])

  return { ...now, examples: list, example: list[now.index], play, stage }
}
