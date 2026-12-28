// 휴대폰 가게 상세의 '저장'과 '다녀왔어요', 그리고 이 식당의 방문 도장판 (PC는 desktop/DetailPanel이 나눠 놓는다)
import { useStamps } from '../hooks/useStamps'
import SaveKinds from './SaveKinds'
import StampsFail from './StampsFail'
import VisitBoard from './VisitBoard'
import VisitButton from './VisitButton'
import './stamps.css'
import { tr } from '@/core/i18n'

export default function StoreStamp({ store, onJoin }) {
  const stamps = useStamps()
  if (stamps.isError && !stamps.data) return <StampsFail onRetry={stamps.refetch} />
  return (
    <section className="st-store" aria-label={tr('저장과 다녀온 기록')}>
      <SaveKinds store={store} stamps={stamps} onJoin={onJoin} />
      <VisitButton block storeId={store.id} stamps={stamps} onJoin={onJoin} />
      <VisitBoard seals storeId={store.id} stamps={stamps} />
    </section>
  )
}
