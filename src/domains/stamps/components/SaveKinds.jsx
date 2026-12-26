// 가게 상세의 저장 세 가지. 단골과 관심은 하나만 고르고, 같이 고르기는 따로 켠다
import Icon from '@/shared/ui/Icon'
import { tr } from '@/core/i18n'

export const KINDS = [
  { key: 'regular', icon: 'star', name: '단골' },
  { key: 'wish', icon: 'bookmark', name: '관심' },
  { key: 'together', icon: 'users', name: '같이 고르기' },
]
export const isIn = (saved, key) => (key === 'together' ? Boolean(saved?.together) : saved?.kind === key)

export default function SaveKinds({ saved, disabled, onPick }) {
  return (
    <div className="sv-kinds" role="group" aria-label={tr('이 식당 저장하기')}>
      {KINDS.map(({ key, icon, name }) => (
        <button key={key} type="button" aria-pressed={isIn(saved, key)} disabled={disabled} onClick={() => onPick(key, !isIn(saved, key))}>
          <Icon name={icon} size={24} />{tr(name)}
        </button>
      ))}
    </div>
  )
}
