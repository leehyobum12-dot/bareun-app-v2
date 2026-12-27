// 같이 고르기 (/pick/:id#식당번호): 링크를 받은 사람이 로그인 없이 가고 싶은 식당에 투표한다
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { SkeletonCard } from '@/shared/ui/Skeleton'
import { useToast } from '@/shared/ui/ToastProvider'
import PickFrame from '../components/PickFrame'
import PickStore from '../components/PickStore'
import { PicksApi } from '../api/picks.api'
import { useOffToday } from '@/domains/restaurant/hooks/useOffToday'
import { regionsQuery } from '@/domains/restaurant/lib/storeQueries'
import { ballotPath, ballotRegions, countVotes, forgetBallots, isPickId, readBallotHash, voterOf } from '../lib/ballot'
import { poolQuery } from '../lib/pool'
import { publicUrl, shareLink } from '../lib/share'
import { storeName, tr } from '@/core/i18n'

const REFRESH_MS = 10_000 // 보고 있는 동안 다른 사람의 표를 다시 받는 간격
const same = (a, b) => a.length === b.length && a.every((n) => b.includes(n))

export default function GroupPick() {
  const { id } = useParams()
  const { hash, state } = useLocation()
  const navigate = useNavigate()
  const link = useMemo(() => readBallotHash(hash), [hash])
  const onDraw = () => navigate('/today', { replace: true })
  if (!isPickId(id) || !link) return <Broken onDraw={onDraw} />
  return <Ballot key={id + hash} id={id} {...link} made={Boolean(state?.made)} onDraw={onDraw} />
}

const Notice = ({ title, description, onDraw }) => (
  <PickFrame title={tr('같이 고르기')}><EmptyState title={title} description={description} actionLabel={tr('새로 고르기')} onAction={onDraw} /></PickFrame>
)
const Broken = ({ onDraw }) => <Notice title={tr('링크가 잘렸거나 올바르지 않아요')} description={tr('보낸 분에게 링크를 다시 받아 주세요.')} onDraw={onDraw} />

function Ballot({ id, storeIds, codes, made, onDraw }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [voter] = useState(() => voterOf(id, storeIds, codes))
  const key = ['group-pick', id]
  const { data: ballot, isError, refetch } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const found = await PicksApi.get(id, voter)
      if (!found) forgetBallots(id) // 끝난 투표를 '최근 투표'에 남기지 않는다
      return found
    },
    staleTime: 0,
    refetchInterval: (query) => (query.state.data === null ? false : REFRESH_MS),
  })
  // 고른 식당만 요청하면 어느 식당인지 서버가 알게 되므로 그 지역 전체에서 찾는다
  const { data: index, isError: indexFailed, refetch: refetchIndex } = useQuery({ ...regionsQuery, enabled: codes.length > 0 })
  const regions = useMemo(() => (index || !codes.length ? ballotRegions(codes, index) : undefined), [codes, index])
  const { data: cards, isError: cardsFailed, refetch: refetchCards } = useQuery(poolQuery(regions))
  const { data: offToday } = useOffToday()
  const options = useMemo(() => cards && storeIds.map((storeId) => cards.find((s) => s.id === storeId) ?? null), [cards, storeIds])

  const mine = ballot?.votes.find((v) => v.mine)
  const [draft, setDraft] = useState(null) // 고치는 중인 선택. 없으면 보낸 표를 보여 준다
  const [typed, setTyped] = useState(null)
  const chosen = draft ?? mine?.choices ?? []
  const name = typed ?? mine?.name ?? ''
  const changed = !same(chosen, mine?.choices ?? []) || name.trim() !== (mine?.name ?? '')
  const toggle = (n) => setDraft(chosen.includes(n) ? chosen.filter((c) => c !== n) : [...chosen, n])

  const vote = useMutation({
    networkMode: 'always',
    mutationFn: () => PicksApi.vote(id, voter, chosen, name.trim()),
    onSuccess: async (after) => {
      await queryClient.cancelQueries({ queryKey: key }) // 투표 전에 떠난 요청이 늦게 와서 되돌리지 않게 한다
      queryClient.setQueryData(key, after)
      setDraft(null)
      setTyped(null)
      toast.success(chosen.length ? tr('투표했어요. 마음이 바뀌면 다시 고를 수 있어요.') : tr('투표를 거뒀어요.'))
    },
    onError: (e) => toast.error(e.message),
  })

  const [manual, setManual] = useState(false)
  const url = publicUrl(ballotPath(id, storeIds, codes))
  const share = async () => {
    const result = await shareLink({ title: tr('오늘 어디서 먹을까요?'), text: tr('가고 싶은 식당을 골라 주세요. 로그인 없이 바로 고를 수 있어요.'), url })
    if (result === 'copied') toast.success(tr('링크를 복사했어요. 카카오톡에 붙여 넣어 보내세요.'))
    setManual(result === 'failed')
  }

  if (ballot === null) return <Notice title={tr('끝난 투표예요')} description={tr('투표는 만든 지 7일이 지나면 지워져요.')} onDraw={onDraw} />
  if (ballot && ballot.options !== storeIds.length) return <Broken onDraw={onDraw} />

  const loaded = ballot && options
  const failed = !loaded && ((isError && !ballot) || ((cardsFailed || indexFailed) && !cards))
  const { rows, top } = loaded ? countVotes(ballot.votes, ballot.options) : { rows: [], top: -1 }
  const people = ballot?.votes.length ?? 0
  const canVote = changed && (chosen.length > 0 || Boolean(mine))

  const shareFirst = !canVote && (made || Boolean(mine)) // 만들었거나 투표를 마친 사람은 보내기가 다음 할 일이다

  return (
    <PickFrame title={tr('같이 고르기')} foot={loaded && (
      <>
        <Button variant={shareFirst ? 'primary' : 'soft'} size="lg" onClick={share}><Icon name="share" size={20} />{tr('친구에게 보내기')}</Button>
        <Button variant={shareFirst ? 'soft' : 'primary'} size="lg" disabled={!canVote || vote.isPending} onClick={() => vote.mutate()}>
          <Icon name="check" size={20} />{!mine ? tr('투표하기') : !changed ? tr('투표했어요') : chosen.length ? tr('투표 고치기') : tr('투표 거두기')}
        </Button>
      </>
    )}>
      {failed ? (
        <EmptyState title={tr('투표를 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => { refetch(); if (regions) refetchCards(); else refetchIndex() }} />
      ) : !loaded ? (
        <div className="pk-list pk-list--one">{storeIds.map((s) => <SkeletonCard key={s} />)}</div>
      ) : (
        <>
          <div className="pk-ask">
            <h2>{tr('오늘 어디서 먹을까요?')}</h2>
            <p>{made && !people ? tr('투표를 만들었어요. 이제 친구에게 보내 보세요.') : tr('가고 싶은 식당을 모두 골라 주세요. 로그인하지 않아도 돼요.')}</p>
          </div>
          {manual && <label className="pk-manual">{tr('이 링크를 길게 눌러 복사해 주세요.')}<input className="input" readOnly value={url} onFocus={(e) => e.target.select()} /></label>}
          <ul className="pk-list pk-list--one">
            {options.map((store, i) => {
              const { count, names, unnamed } = rows[i]
              const on = chosen.includes(i + 1)
              const voters = [...names, ...(unnamed ? [tr('이름 없이 {unnamed}명', { unnamed })] : [])].join(', ')
              return (
                <li key={storeIds[i]} className={`card pk-card pk-vote ${on ? 'on' : ''}`}>
                  {store ? (
                    <label className="pk-open">
                      <input type="checkbox" checked={on} onChange={() => toggle(i + 1)} aria-label={tr('{store_name} 고르기', { store_name: storeName(store.store_name) })} />
                      <PickStore store={store} off={offToday?.[store.id]} />
                      <i className="pk-check" aria-hidden="true"><Icon name="check" size={18} strokeWidth={3} /></i>
                    </label>
                  ) : <p className="pk-gone">{tr('지금은 볼 수 없는 식당이에요.')}</p>}
                  <div className="pk-result">
                    <div className="pk-bar" aria-hidden="true"><i style={{ width: `${people ? (count / people) * 100 : 0}%` }} /></div>
                    <p><b>{tr('{count}표', { count })}</b>{voters && ` · ${voters}`}</p>
                    {top === i && <span className="pk-top-badge">{tr('가장 많이 골랐어요')}</span>}
                    {store && <Link to={`/r/${store.id}`} state={{ fromApp: true }} aria-label={tr('{store_name} 가게 정보', { store_name: storeName(store.store_name) })}>{tr('가게 정보')}</Link>}
                  </div>
                </li>
              )
            })}
          </ul>
          <label className="pk-name">{tr('이름이나 별명 (선택)')}
            <input className="input" value={name} maxLength={10} placeholder={tr('예: 민지')} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
          </label>
          <p className="pk-hint">{people ? tr('{people}명이 투표했어요.', { people }) : tr('아직 투표한 사람이 없어요.')} {tr('링크를 가진 사람은 이름과 고른 식당을 볼 수 있어요. 만든 지 7일이 지나면 모두 지워요.')}</p>
        </>
      )}
    </PickFrame>
  )
}
