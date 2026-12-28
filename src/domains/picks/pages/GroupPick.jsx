// 같이 고르기 (/pick/:id#식당번호): 링크를 받은 사람이 로그인 없이 가고 싶은 식당에 투표한다
import { useMemo } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Ballot, { BrokenBallot } from '../components/Ballot'
import PickStore from '../components/PickStore'
import { useOffToday } from '@/domains/restaurant/hooks/useOffToday'
import { regionsQuery } from '@/domains/restaurant/lib/storeQueries'
import { ballotPath, ballotRegions, isPickId, readBallotHash, storeBallots } from '../lib/ballot'
import { poolQuery } from '../lib/pool'
import { storeName, tr } from '@/core/i18n'

export default function GroupPick() {
  const { id } = useParams()
  const { hash, state } = useLocation()
  const navigate = useNavigate()
  const link = useMemo(() => readBallotHash(hash), [hash])
  const onNew = () => navigate('/today', { replace: true })
  if (!isPickId(id) || !link) return <BrokenBallot onNew={onNew} />
  return <StoreBallot key={id + hash} id={id} {...link} made={Boolean(state?.made)} onNew={onNew} />
}

function StoreBallot({ id, storeIds, codes, made, onNew }) {
  // 고른 식당만 요청하면 어느 식당인지 서버가 알게 되므로 그 지역 전체에서 찾는다
  const { data: index, isError: indexFailed, refetch: refetchIndex } = useQuery({ ...regionsQuery, enabled: codes.length > 0 })
  const regions = useMemo(() => (index || !codes.length ? ballotRegions(codes, index) : undefined), [codes, index])
  const { data: cards, isError: cardsFailed, refetch: refetchCards } = useQuery(poolQuery(regions))
  const { data: offToday } = useOffToday()

  const options = cards && storeIds.map((storeId) => {
    const store = cards.find((s) => s.id === storeId)
    if (!store) return { key: storeId }
    const name = storeName(store.store_name)
    return {
      key: storeId,
      label: tr('{store_name} 고르기', { store_name: name }),
      body: <PickStore store={store} off={offToday?.[store.id]} />,
      link: <Link to={`/r/${store.id}`} state={{ fromApp: true }} aria-label={tr('{store_name} 가게 정보', { store_name: name })}>{tr('가게 정보')}</Link>,
    }
  })

  return (
    <Ballot id={id} count={storeIds.length} options={options} ballots={storeBallots} what={{ stores: storeIds, codes }} path={ballotPath(id, storeIds, codes)}
      words={{
        ask: tr('오늘 어디서 먹을까요?'),
        guide: tr('가고 싶은 식당을 모두 골라 주세요. 로그인하지 않아도 돼요.'),
        share: tr('가고 싶은 식당을 골라 주세요. 로그인 없이 바로 고를 수 있어요.'),
        privacy: tr('링크를 가진 사람은 이름과 고른 식당을 볼 수 있어요. 만든 지 7일이 지나면 모두 지워요.'),
      }}
      made={made} failed={(cardsFailed || indexFailed) && !cards} onRetry={() => (regions ? refetchCards() : refetchIndex())} onNew={onNew} />
  )
}
