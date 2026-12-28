// 초대받은 사람이 보는 화면 (/friends/invite/:id). 로그인하기 전에는 누가 보냈는지 보여 주지 않는다
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import { ListWait } from '@/shared/ui/loading/Loading'
import { useAuth } from '@/domains/auth'
import { tr } from '@/core/i18n'
import { FriendsApi } from '../api/friends.api'
import FriendsFrame, { Avatar } from '../components/FriendsFrame'
import NameForm from '../components/NameForm'
import { useFriendAction } from '../hooks/useFriends'
import { isId } from '../lib/friends'

export default function Invite() {
  const { id } = useParams()
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const known = isId(id)
  const signIn = () => navigate(user ? '/' : '/login', { state: { feature: 'invite', storeId: id } })
  return (
    <FriendsFrame title={tr('친구 초대')} back="/">
      {!known ? <Closed />
        : loading ? <ListWait />
        : user?.onboardingCompleted ? <Letter key={id} id={id} />
        : (
          <>
            <div className="fr-ask fr-ask--center"><h2>{tr('친구 초대를 받았어요')}</h2><p>{tr('바른인증식당에서 서로 받아들인 친구끼리 식당을 주고받아요. 누가 보냈는지는 로그인하면 볼 수 있어요.')}</p></div>
            <Button size="lg" block onClick={signIn}>{tr('로그인하고 초대 보기')}</Button>
            <Button size="lg" block variant="ghost" onClick={() => navigate('/')}>{tr('식당만 둘러보기')}</Button>
          </>
        )}
    </FriendsFrame>
  )
}

function Closed() {
  const navigate = useNavigate()
  return <EmptyState title={tr('지금은 쓸 수 없는 초대예요')} description={tr('7일이 지났거나 이미 쓴 링크예요. 보낸 분에게 새로 받아 주세요.')} actionLabel={tr('식당 보러 가기')} onAction={() => navigate('/')} />
}

function Letter({ id }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const key = ['friend-invite', id]
  const { data, isError, error, refetch } = useQuery({ queryKey: key, queryFn: () => FriendsApi.seeInvite(id), staleTime: 0 })
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })
  const join = useFriendAction(() => FriendsApi.joinInvite(id), refresh)
  const toFriends = () => navigate('/friends', { replace: true })

  if (isError && !data) return <EmptyState title={tr('초대를 불러오지 못했어요')} description={error.message} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
  if (!data) return <ListWait />
  const { state, name, me } = data
  if (state === 'mine') return <EmptyState title={tr('내가 보낸 초대예요')} description={tr('친구가 이 링크를 열고 받아들이면 알림으로 알려 드려요.')} actionLabel={tr('친구 화면으로')} onAction={toFriends} />
  if (state === 'friend') return <EmptyState title={tr('이미 {name} 님과 친구예요', { name })} actionLabel={tr('친구 화면으로')} onAction={toFriends} />
  if (state === 'sent') return <EmptyState title={tr('{name} 님의 확인을 기다려요', { name })} description={tr('{name} 님이 한 번 더 확인하면 친구가 돼요. 알림으로 알려 드릴게요.', { name })} actionLabel={tr('친구 화면으로')} onAction={toFriends} />
  if (state !== 'open') return <Closed />
  return (
    <>
      <div className="fr-ask fr-ask--center">
        <Avatar name={name} big />
        <h2>{tr('{name} 님의 친구가 되시겠어요?', { name })}</h2>
        <p>{tr('별명은 누구나 정할 수 있어요. 링크를 보낸 사람이 아는 사람인지 확인해 주세요.')}</p>
      </div>
      <dl className="card fr-shown">
        <div><dt>{tr('친구에게 보이는 것')}</dt><dd>{me ? tr('내 별명 ({name}), 내가 보낸 메시지와 식당', { name: me }) : tr('내 별명, 내가 보낸 메시지와 식당')}</dd></div>
        <div><dt>{tr('보이지 않는 것')}</dt><dd>{tr('이메일, 이름, 위치, 저장한 식당, 다녀온 곳, 밥 일기')}</dd></div>
      </dl>
      {me ? <Button size="lg" block disabled={join.isPending} onClick={() => join.mutate()}>{tr('친구 하기')}</Button>
        : <NameForm label={tr('다음')} onDone={refresh} />}
      <Button size="lg" block variant="ghost" onClick={() => navigate('/', { replace: true })}>{tr('안 할래요')}</Button>
      <p className="fr-hint fr-center">{tr('안 해도 상대에게 알리지 않아요.')}</p>
    </>
  )
}
