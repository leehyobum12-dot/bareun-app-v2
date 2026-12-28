// 사장님 팔로우. 저장(단골·관심)과는 따로다
import { useAuth } from '@/domains/auth'
import Icon from '@/shared/ui/Icon'
import { tr } from '@/core/i18n'
import { useFollow } from '../hooks/useFeed'
import './feed.css'

export default function FollowButton({ storeId, name, following, onJoin, onOff }) {
  const { user } = useAuth()
  const follow = useFollow()
  const press = async () => {
    if (!user) return onJoin()
    if (following && onOff && !(await onOff())) return
    follow.mutate({ storeId, on: !following })
  }
  return (
    <button type="button" className={`fd-follow ${following ? 'on' : ''}`} aria-pressed={following} disabled={follow.isPending} onClick={press}
      aria-label={tr('{name} 사장님 팔로우', { name })}>
      <Icon name={following ? 'check' : 'plus'} size={18} />{following ? tr('팔로우 중') : tr('팔로우')}
    </button>
  )
}
