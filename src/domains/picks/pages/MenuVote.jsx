// 메뉴 투표 (/menu/:id#음식): 링크를 받은 사람이 로그인 없이 먹고 싶은 음식에 투표한다
import { useMemo } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import Dish from '@/shared/ui/Dish'
import Ballot, { BrokenBallot } from '../components/Ballot'
import '../components/menu.css'
import { isPickId, menuBallots } from '../lib/ballot'
import { foodOf, menuPath, readMenuHash } from '../lib/menu'
import { useSeeStores } from '../hooks/useSeeStores'
import { tr } from '@/core/i18n'

export default function MenuVote() {
  const { id } = useParams()
  const { hash, state } = useLocation()
  const navigate = useNavigate()
  const seeStores = useSeeStores()
  const dishes = useMemo(() => readMenuHash(hash), [hash])
  const onNew = () => navigate('/menu', { replace: true })
  if (!isPickId(id) || !dishes) return <BrokenBallot onNew={onNew} />

  const options = dishes.map((dish) => {
    const food = tr(foodOf(dish).name)
    return {
      key: dish,
      label: tr('{store_name} 고르기', { store_name: food }),
      body: <><span className="mn-dish"><Dish kind={dish} /></span><strong className="mn-name">{food}</strong></>,
      link: <button type="button" className="mn-see" onClick={() => seeStores(dish)} aria-label={tr('{food} 식당 보기', { food })}>{tr('이 음식 식당 보기')}</button>,
    }
  })

  return (
    <Ballot key={id + hash} id={id} count={dishes.length} options={options} ballots={menuBallots} what={{ dishes }} path={menuPath(id, dishes)}
      words={{
        ask: tr('오늘 뭐 먹을까요?'),
        guide: tr('먹고 싶은 음식을 모두 골라 주세요. 로그인하지 않아도 돼요.'),
        share: tr('먹고 싶은 음식을 골라 주세요. 로그인 없이 바로 고를 수 있어요.'),
        privacy: tr('링크를 가진 사람은 이름과 고른 음식을 볼 수 있어요. 만든 지 7일이 지나면 모두 지워요.'),
      }}
      made={Boolean(state?.made)} onNew={onNew} />
  )
}
