// 내가 추천한 식당 (/local/mine): 추천이 어디까지 왔는지
import { useNavigate } from 'react-router-dom'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import LocalFrame from '../components/LocalFrame'
import { LocalApi } from '../api/local.api'
import { useLocalChange, useMyLocal } from '../hooks/useLocal'
import { progressOf } from '../lib/local'
import { storeName, tr } from '@/core/i18n'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

const STEPS = ['보냄', '영업 확인', '3명 추천', '소개']

function Pick({ pick, countsFrom }) {
  const confirm = useConfirm()
  const navigate = useNavigate()
  const toast = useToast()
  const now = progressOf(pick, countsFrom)
  const remove = useLocalChange(() => LocalApi.remove(pick.id), () => toast.success(tr('추천을 거뒀어요.')))
  return (
    <section className="card lc-mine">
      <div className="lc-mine-head"><h2>{storeName(pick.store_name)}</h2><span className={now.tone ?? ''}>{now.name}</span></div>
      {now.step && (
        <ol className="lc-steps" aria-label={tr('{steps}단계 가운데 {step}단계까지 왔어요', { steps: STEPS.length, step: now.step })}>
          {STEPS.map((name, i) => <li key={name} className={i < now.step ? 'on' : ''}><i>{i < now.step && <Icon name="check" size={18} />}</i>{tr(name)}</li>)}
        </ol>
      )}
      <p>{now.text}</p>
      <q className="lc-quote">{pick.line}</q>
      {pick.line_hidden && <p className="lc-hint">{tr('이 소개는 다른 손님에게 보이지 않아요. 건강 효과를 말하거나 알맞지 않은 내용이 있을 수 있어요. 추천 수에는 그대로 들어가요.')}</p>}
      <div className="lc-mine-foot">
        {pick.state === 'shown' && <Button variant="ghost" onClick={() => navigate(`/local/${pick.store_id}`)}>{tr('소개 화면 보기')}</Button>}
        {now.ask && <Button variant="ghost" onClick={() => navigate('/help')}>{tr('문의하기')}</Button>}
        <button type="button" className="lc-link" disabled={remove.isPending} aria-label={tr('{store_name} 추천 거두기', { store_name: storeName(pick.store_name) })} onClick={async () => (await confirm(tr('이 추천을 거둘까요?\n적어 주신 소개도 함께 지워져요.'), { danger: true, confirmLabel: tr('추천 거두기') })) && remove.mutate()}>{tr('추천 거두기')}</button>
      </div>
    </section>
  )
}

export default function LocalMine() {
  const navigate = useNavigate()
  const { data, isError, refetch } = useMyLocal()
  return (
    <LocalFrame title={tr('내가 추천한 식당')} back="/mypage">
      <div className="lc-in lc-body">
        {isError && !data ? (
          <EmptyState title={tr('추천한 식당을 불러오지 못했어요')} description={tr('인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} actionLabel={tr('다시 시도')} onAction={() => refetch()} />
        ) : !data ? <p className="lc-wait" role="status">{tr('불러오는 중이에요.')}</p> : !data.picks.length ? (
          <EmptyState title={tr('아직 추천한 식당이 없어요')} description={tr('음식에 정성을 들이는 동네 식당을 알려 주세요.')} actionLabel={tr('식당 추천하기')} onAction={() => navigate('/local/new')} />
        ) : (
          <>
            {data.picks.map((p) => <Pick key={p.id} pick={p} countsFrom={data.counts_from} />)}
            <p className="lc-note">{tr('추천은 등급 점수에 들어가지 않아요. 점수 때문이 아니라 정말 좋은 곳만 모으려고 해요.')}</p>
          </>
        )}
      </div>
    </LocalFrame>
  )
}
