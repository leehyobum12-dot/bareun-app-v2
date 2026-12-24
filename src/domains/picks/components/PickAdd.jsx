// 가게 상세의 '같이 고르기에 담기'. 담은 식당은 '오늘 여기 어때요'에서 모아 보낸다
import { useNavigate } from 'react-router-dom'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { MAX_PICKS } from '../lib/draw'
import { useDrawStore } from '../stores/drawStore'
import { tr } from '@/core/i18n'

export default function PickAdd({ store }) {
  const navigate = useNavigate()
  const toast = useToast()
  const { list, add } = useDrawStore()
  const added = list?.some((p) => p.store.id === store.id)
  const press = () => {
    if (added) return navigate('/today')
    if (add(store)) toast.success(tr('담았어요. 몇 곳 더 담아 친구에게 보내 보세요.'))
    else toast.error(tr('{MAX_PICKS}곳까지 담을 수 있어요. 담은 식당에서 하나를 빼 주세요.', { MAX_PICKS }))
  }
  return (
    <Button variant="ghost" block className="pk-add" onClick={press}>
      <Icon name={added ? 'check' : 'users'} size={20} />{added ? tr('담은 식당 {count}곳 보기', { count: list.length }) : tr('친구와 같이 고르기에 담기')}
    </Button>
  )
}
