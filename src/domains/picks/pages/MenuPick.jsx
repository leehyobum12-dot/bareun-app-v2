// 메뉴 고르기 (/menu): 무엇을 먹을지 돌려서 정하거나, 친구에게 링크를 보내 투표한다
import { Link } from 'react-router-dom'
import Button from '@/shared/ui/Button'
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import { useAppState } from '@/shared/hooks/useAppState'
import { FOODS } from '@/domains/restaurant/constants'
import PickFrame from '../components/PickFrame'
import PickTabs from '../components/PickTabs'
import { menuBallots } from '../lib/ballot'
import { foodOf, MAX_MENUS, menuPath, MIN_MENUS } from '../lib/menu'
import { useMenuStore } from '../stores/menuStore'
import { useSeeStores } from '../hooks/useSeeStores'
import { useSpin } from '../hooks/useSpin'
import { useStartMenuVote } from '../hooks/useStartMenuVote'
import { tr } from '@/core/i18n'

const ALL = FOODS.map((f) => f.dish)

export default function MenuPick() {
  const off = useAppState().off.group_pick
  const { chosen, winner, toggle, setWinner } = useMenuStore()
  const { lit, spin } = useSpin(setWinner)
  const start = useStartMenuVote()
  const seeStores = useSeeStores()
  const spinning = lit !== null
  const shown = lit ?? winner
  const ballots = menuBallots.list()

  const onSpin = () => {
    window.scrollTo({ top: 0 }) // 결과는 맨 위에 나온다
    spin(chosen.length ? chosen : ALL)
  }

  return (
    <PickFrame wide title={tr('오늘 뭐 먹을까요?')} foot={(
      <>
        <Button variant="soft" size="lg" disabled={spinning || chosen.length === 1} onClick={onSpin}>
          <Icon name="shuffle" size={20} />{spinning ? tr('돌리는 중') : winner ? tr('다시 돌리기') : tr('돌리기')}
        </Button>
        {off === undefined && (
          <Button size="lg" disabled={spinning || chosen.length < MIN_MENUS || chosen.length > MAX_MENUS || start.isPending} onClick={() => start.mutate(chosen)}>
            <Icon name="users" size={20} />{tr('친구와 투표하기')}
          </Button>
        )}
      </>
    )}>
      <PickTabs />
      {shown ? (
        <section className="card mn-result">
          <Dish kind={shown} />
          <div>
            <p>{spinning ? tr('무엇이 나올까요?') : tr('오늘은 이 음식 어때요?')}</p>
            <strong aria-hidden={spinning}>{tr(foodOf(shown).name)}</strong>
          </div>
          <Button size="sm" disabled={spinning} onClick={() => seeStores(shown)}>{tr('이 음식 식당 보기')}</Button>
        </section>
      ) : (
        <p className="pk-lead">{tr('먹고 싶은 음식을 골라 돌리거나, 친구에게 보내 투표해 보세요.')}</p>
      )}
      <p className="mn-said" role="status">{!spinning && winner ? tr('{food} 나왔어요.', { food: tr(foodOf(winner).name) }) : ''}</p>

      <ul className="mn-foods" aria-label={tr('음식')}>
        {FOODS.map(({ name, dish }) => (
          <li key={dish}>
            <label className={`card mn-food ${chosen.includes(dish) ? 'on' : ''} ${shown === dish ? 'lit' : ''}`}>
              <input type="checkbox" checked={chosen.includes(dish)} disabled={spinning} onChange={() => toggle(dish)} />
              <Dish kind={dish} />
              <span>{tr(name)}</span>
              <i className="pk-check" aria-hidden="true"><Icon name="check" size={16} strokeWidth={3} /></i>
            </label>
          </li>
        ))}
      </ul>

      <p className="pk-hint">
        {tr('고르지 않고 돌리면 모든 음식에서 하나가 나와요.')}
        {off === undefined && ` ${tr('투표에는 {min}개에서 {max}개까지 넣을 수 있어요.', { min: MIN_MENUS, max: MAX_MENUS })}`}
      </p>
      {off !== undefined && <p className="pk-hint">{off || tr('지금은 같이 고르기를 쓸 수 없어요. 잠시 후 다시 시도해 주세요.')}</p>}

      {ballots.length > 0 && (
        <section className="pk-mine">
          <h2>{tr('최근 투표')}</h2>
          <ul>
            {ballots.slice(0, 3).map((b) => (
              <li key={b.id}><Link to={menuPath(b.id, b.dishes)}><Icon name="list-checks" size={20} /><span>{b.dishes.map(foodOf).filter(Boolean).map((f) => tr(f.name)).join(', ')}</span><Icon name="chevron-right" size={18} /></Link></li>
            ))}
          </ul>
        </section>
      )}
    </PickFrame>
  )
}
