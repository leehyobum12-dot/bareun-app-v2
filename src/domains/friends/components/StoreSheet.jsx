// 저장한 식당 가운데 하나를 골라 친구에게 보낸다
import { useNavigate } from 'react-router-dom'
import Dish from '@/shared/ui/Dish'
import EmptyState from '@/shared/ui/EmptyState'
import { ListWait } from '@/shared/ui/loading/Loading'
import { useStamps } from '@/domains/stamps/hooks/useStamps'
import { placeName, storeName, tr } from '@/core/i18n'
import Sheet from './Sheet'

export default function StoreSheet({ onPick, onClose }) {
  const navigate = useNavigate()
  const { data, isError, refetch } = useStamps()
  const stores = data?.saved.filter((s) => s.shown)
  return (
    <Sheet title={tr('보낼 식당 고르기')} onClose={onClose}>
      {isError && !data ? <EmptyState title={tr('저장한 식당을 불러오지 못했어요.')} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
        : !data ? <ListWait />
        : !stores.length ? <EmptyState title={tr('저장한 식당이 없어요')} description={tr('마음에 드는 식당을 저장해 두면 여기서 골라 보낼 수 있어요.')} actionLabel={tr('식당 찾아보기')} onAction={() => navigate('/')} />
        : (
          <ul className="fr-stores">
            {stores.map((s) => (
              <li key={s.id}><button type="button" onClick={() => onPick(s)}><Dish store={s} /><span><strong>{storeName(s.store_name)}</strong><small>{placeName(s.si, s.emd)}</small></span></button></li>
            ))}
          </ul>
        )}
    </Sheet>
  )
}
