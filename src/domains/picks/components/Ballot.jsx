// 투표 화면. 식당 투표(/pick/:id)와 메뉴 투표(/menu/:id)가 함께 쓴다
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { SkeletonCard } from '@/shared/ui/Skeleton'
import { useToast } from '@/shared/ui/ToastProvider'
import PickFrame from './PickFrame'
import { PicksApi } from '../api/picks.api'
import { countVotes } from '../lib/ballot'
import { publicUrl, shareLink } from '../lib/share'
import { tr } from '@/core/i18n'

const REFRESH_MS = 10_000 // 보고 있는 동안 다른 사람의 표를 다시 받는 간격
const same = (a, b) => a.length === b.length && a.every((n) => b.includes(n))

const Notice = ({ title, description, onNew }) => (
  <PickFrame title={tr('같이 고르기')}><EmptyState title={title} description={description} actionLabel={tr('새로 고르기')} onAction={onNew} /></PickFrame>
)
export const BrokenBallot = ({ onNew }) => <Notice title={tr('링크가 잘렸거나 올바르지 않아요')} description={tr('보낸 분에게 링크를 다시 받아 주세요.')} onNew={onNew} />

/**
 * @param {object[] | undefined} options 고를 것들 { key, label, body, link }. 아직 받는 중이면 undefined, body가 없으면 지금은 고를 수 없는 것
 * @param {{ voterOf, forget }} ballots 이 기기의 투표 (lib/ballot.js), what은 거기에 함께 적을 것
 * @param {{ ask, guide, share, privacy }} words 무엇을 고르는지에 따라 다른 말
 * @param {boolean} failed 고를 것들을 받지 못했는지. onRetry로 다시 받는다
 */
export default function Ballot({ id, count, options, ballots, what, path, words, made, failed: optionsFailed = false, onRetry, onNew }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [voter] = useState(() => ballots.voterOf(id, what))
  const key = ['group-pick', id]
  const { data: ballot, isError, refetch } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const found = await PicksApi.get(id, voter)
      if (!found) ballots.forget(id) // 끝난 투표를 '최근 투표'에 남기지 않는다
      return found
    },
    staleTime: 0,
    refetchInterval: (query) => (query.state.data === null ? false : REFRESH_MS),
  })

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
  const url = publicUrl(path)
  const share = async () => {
    const result = await shareLink({ title: words.ask, text: words.share, url })
    if (result === 'copied') toast.success(tr('링크를 복사했어요. 카카오톡에 붙여 넣어 보내세요.'))
    setManual(result === 'failed')
  }

  if (ballot === null) return <Notice title={tr('끝난 투표예요')} description={tr('투표는 만든 지 7일이 지나면 지워져요.')} onNew={onNew} />
  if (ballot && ballot.options !== count) return <BrokenBallot onNew={onNew} />

  const loaded = ballot && options
  const failed = !loaded && ((isError && !ballot) || optionsFailed)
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
        <EmptyState title={tr('투표를 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => { refetch(); onRetry?.() }} />
      ) : !loaded ? (
        <div className="pk-list pk-list--one">{Array.from({ length: count }, (_, i) => <SkeletonCard key={i} />)}</div>
      ) : (
        <>
          <div className="pk-ask">
            <h2>{words.ask}</h2>
            <p>{made && !people ? tr('투표를 만들었어요. 이제 친구에게 보내 보세요.') : words.guide}</p>
          </div>
          {manual && <label className="pk-manual">{tr('이 링크를 길게 눌러 복사해 주세요.')}<input className="input" readOnly value={url} onFocus={(e) => e.target.select()} /></label>}
          <ul className="pk-list pk-list--one">
            {options.map((option, i) => {
              const { count: votes, names, unnamed } = rows[i]
              const on = chosen.includes(i + 1)
              const voters = [...names, ...(unnamed ? [tr('이름 없이 {unnamed}명', { unnamed })] : [])].join(', ')
              return (
                <li key={option.key} className={`card pk-card pk-vote ${on ? 'on' : ''}`}>
                  {option.body ? (
                    <label className="pk-open">
                      <input type="checkbox" checked={on} onChange={() => toggle(i + 1)} aria-label={option.label} />
                      {option.body}
                      <i className="pk-check" aria-hidden="true"><Icon name="check" size={18} strokeWidth={3} /></i>
                    </label>
                  ) : <p className="pk-gone">{tr('지금은 볼 수 없는 식당이에요.')}</p>}
                  <div className="pk-result">
                    <div className="pk-bar" aria-hidden="true"><i style={{ width: `${people ? (votes / people) * 100 : 0}%` }} /></div>
                    <p><b>{tr('{count}표', { count: votes })}</b>{voters && ` · ${voters}`}</p>
                    {top === i && <span className="pk-top-badge">{tr('가장 많이 골랐어요')}</span>}
                    {option.link}
                  </div>
                </li>
              )
            })}
          </ul>
          <label className="pk-name">{tr('이름이나 별명 (선택)')}
            <input className="input" value={name} maxLength={10} placeholder={tr('예: 민지')} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
          </label>
          <p className="pk-hint">{people ? tr('{people}명이 투표했어요.', { people }) : tr('아직 투표한 사람이 없어요.')} {words.privacy}</p>
        </>
      )}
    </PickFrame>
  )
}
