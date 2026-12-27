// 핸드폰의 AI 소개: 제목 → 움직이는 그림 → 질문 예시를 위에서 아래로
import Button from '@/shared/ui/Button'
import { tr } from '@/core/i18n'
import { useAiDemo } from '../../lib/useAiDemo'
import AiStage, { AiExamples } from '../AiStage'
import './aiIntro.mobile.css'

export default function AiIntroMobile({ note, onAsk }) {
  const demo = useAiDemo()
  return (
    <section className="wm-ai" aria-labelledby="wm-ai-title">
      <h2 id="wm-ai-title">{tr('먹고 싶은 걸 말하면 AI가 골라 드려요')}</h2>
      <p>{tr('정부·지자체가 지정한 식당 중에서 세 곳까지 추천해요.')}</p>
      <AiStage demo={demo} />
      <AiExamples demo={demo} />
      <Button variant="soft" size="lg" block onClick={onAsk}>{tr('AI에게 물어보기')}</Button>
      <small>{note}</small>
    </section>
  )
}
