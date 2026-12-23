import Icon from '@/shared/ui/Icon'

/** 손님에게 보이는지. 숨긴 것과 공개 확인이 안 된 것을 나눠 보여 준다 */
export default function StoreState({ store }) {
  if (store.is_closed) return <span className="status-tone bad"><Icon name="close" size={16} />숨김</span>
  if (!store.is_verified) return <span className="status-tone warn"><Icon name="alert" size={16} />공개 전</span>
  return <span className="status-tone good"><Icon name="check" size={16} />보임</span>
}
