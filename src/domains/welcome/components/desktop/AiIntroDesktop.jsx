// PC의 AI 소개: 왼쪽에 설명과 질문 예시, 오른쪽에 움직이는 그림
import Button from '@/shared/ui/Button'
import { tr } from '@/core/i18n'
import { useAiDemo } from '../../lib/useAiDemo'
import AiStage, { AiExamples } from '../AiStage'
import './aiIntro.desktop.css'

export default function AiIntroDesktop({ note, onAsk }) {
  const demo = useAiDemo()
  return (
    <section className="wd-ai" aria-labelledby="wd-ai-title">
      <div className="wd-ai-copy">
        <h2 id="wd-ai-title">{tr('먹고 싶은 걸 말하면 AI가 골라 드려요')}</h2>
        <p>{tr('정부·지자체가 지정한 식당 중에서 세 곳까지 추천해요.')}</p>
        <AiExamples demo={demo} />
        <Button size="lg" onClick={onAsk}>{tr('AI에게 물어보기')}</Button>
        <small>{note}</small>
      </div>
      <AiStage demo={demo} />
    </section>
  )
}
