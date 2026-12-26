// 가게 상세의 저장 세 가지. 단골과 관심은 하나만 고르고, 같이 고르기는 따로 켠다
import { Link } from 'react-router-dom'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { MAX_PICKS } from '@/domains/picks/lib/draw'
import { useDrawStore } from '@/domains/picks/stores/drawStore'
import { KINDS } from '../lib/kinds'
import { tr } from '@/core/i18n'

/** stamps: useStamps()의 값 */
export default function SaveKinds({ store, stamps, onJoin }) {
  const { data, signedIn, busy, keep } = stamps
  const toast = useToast()
  const draw = useDrawStore()
  // 로그인하지 않은 손님도 같이 고르기는 쓸 수 있다. 이 기기에서 '오늘 여기 어때요'에 담는다
  const basket = signedIn ? data?.together ?? [] : draw.list?.map((p) => p.store) ?? []
  const kind = data?.saved.find((s) => s.id === store.id)?.kind
  const together = basket.some((s) => s.id === store.id)

  const press = (key, on) => {
    if (signedIn) return keep(store.id, key, on)
    if (key !== 'together') return onJoin()
    if (!on) {
      draw.remove(store.id)
      toast.success(tr('같이 고르기에서 뺐어요.'))
    } else if (draw.add(store)) toast.success(tr('담았어요. 몇 곳 더 담아 친구에게 보내 보세요.'))
    else toast.error(tr('{MAX_PICKS}곳까지 담을 수 있어요. 담은 식당에서 하나를 빼 주세요.', { MAX_PICKS }))
  }

  return (
    <>
      <div className="sv-kinds" role="group" aria-label={tr('이 식당 저장하기')}>
        {KINDS.map(({ key, icon, name }) => {
          const on = key === 'together' ? together : kind === key
          return (
            <button key={key} type="button" aria-pressed={on} disabled={busy || (signedIn && !data)} onClick={() => press(key, !on)}>
              <Icon name={icon} size={24} />{tr(name)}
            </button>
          )
        })}
      </div>
      {together && (
        <Link className="sv-basket" to={signedIn ? '/saved?tab=together' : '/today'}>
          {tr('같이 고르기에 담은 식당 {count}곳 보기', { count: basket.length })}<Icon name="chevron-right" size={18} />
        </Link>
      )}
    </>
  )
}
