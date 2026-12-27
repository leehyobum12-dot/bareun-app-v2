// 손님 추천: 동네 손맛에 소개할 식당을 정하고, 영업 중인 식당 자료를 올린다
import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { dayText, NEED, suspicionsOf, TAGS } from '@/domains/local/lib/local'
import AdminPageHead from '../components/AdminPageHead'
import { Card } from '../components/UsageParts'
import { AdminApi } from '../api/admin.api'
import { count } from '../lib/usageFormat'
import './usage.css'
import './status.css'
import './tools.css'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

const VIEWS = [['ready', '확인할 곳'], ['gathering', '모으는 중'], ['shown', '소개 중'], ['hidden', '내린 곳']]
const EMPTY = { ready: '확인할 식당이 없어요', gathering: '추천을 모으는 식당이 없어요', shown: '소개 중인 식당이 없어요', hidden: '내린 식당이 없어요' }
const PENALTY_URL = 'https://www.foodsafetykorea.go.kr/portal/specialinfo/searchInfoCompany.do?menu_grp=MENU_NEW04'
const CHUNK = 1000
const CHECK_DAYS = 14 // 조회한 지 이보다 오래되면 결과를 믿지 않는다 (local_auto_check.sql의 admin_decide_local과 같다)

/** 식약처 자료에서 저절로 조회한 결과. clear면 관리자가 따로 찾아볼 필요가 없다 */
function Penalty({ check, result }) {
  if (result === 'found') {
    return (
      <>
        <p className="status-tone bad"><Icon name="alert" size={18} />공개된 행정처분이 있어 소개할 수 없어요.</p>
        <ul className="tool-quotes">
          {check.records.map((r, i) => <li key={i}><span><strong>{r.type}</strong><small>{[r.on && `${r.on.replaceAll('-', '. ')}. 확정`, r.reason].filter(Boolean).join(' · ')}</small></span></li>)}
        </ul>
      </>
    )
  }
  if (result === 'clear') return <p className="status-tone good"><Icon name="check" size={18} />공개된 행정처분이 없어요. {koreaDay(check.at)} 저절로 조회</p>
  if (result === 'unmatched') return <p className="status-tone warn"><Icon name="alert" size={18} />식약처 자료에서 같은 가게를 찾지 못했어요. 직접 찾아봐 주세요.</p>
  return <p className="status-tone">행정처분 기록을 아직 조회하지 못했어요. 저절로 다시 조회해요.</p>
}
const koreaDay = (at) => dayText(new Date(Date.parse(at) + 9 * 3600_000).toISOString().slice(0, 10))

function Item({ item: s, view, onDone }) {
  const confirm = useConfirm()
  const toast = useToast()
  const [menu, setMenu] = useState(s.main_menu ?? '')
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const again = view === 'ready' && s.status === 'shown'
  const canShow = s.open && !s.certified && (view === 'ready' || (view === 'hidden' && (s.heritage || s.votes.picks >= NEED)))
  const warnings = suspicionsOf(s.picks)
  // 소개한 뒤 내렸다가 처분이 나온 곳도 결과를 보여 준다. DB를 적용하기 전에는 check가 없다
  const penalty = s.check?.at && Date.now() - Date.parse(s.check.at) < CHECK_DAYS * 86400_000 ? s.check.result : null

  const run = async (work, message) => {
    setBusy(true)
    try {
      await work()
      toast.success(message)
    } catch (e) {
      toast.error(e.message)
    }
    await onDone() // 실패해도 다른 관리자가 먼저 처리했을 수 있어 다시 읽는다
    setBusy(false)
  }

  const saveMenu = (e) => {
    e.preventDefault()
    run(() => AdminApi.setLocalMenu(s.id, menu), menu.trim() ? '대표 메뉴를 저장했습니다.' : '대표 메뉴를 지웠습니다.')
  }
  const menuField = (
    <>
      <label className="label" htmlFor={`menu-${s.id}`}>대표 메뉴 (선택)</label>
      <input id={`menu-${s.id}`} className="input" maxLength={40} value={menu} placeholder="예) 고기국수" onChange={(e) => setMenu(e.target.value)} />
    </>
  )

  return (
    <article className="usage-card tool-item">
      <div className="tool-item-head">
        <strong>{s.store_name}</strong>
        {s.heritage && <span className="status-tone good">백년가게</span>}
        {again && <span className="status-tone warn">다시 확인</span>}
      </div>
      <small>{[s.biz_type, s.road_name ?? s.lot_num, s.licensed_on && `${s.licensed_on.slice(0, 4)}년 영업 신고`].filter(Boolean).join(' · ')}</small>
      <p>추천으로 센 회원 {s.votes.picks}명{s.votes.picks !== s.picks.length && ` (보낸 회원 ${s.picks.length}명, 가입한 지 7일이 안 되면 세지 않아요)`}{s.votes.doubts > 0 && ` · 기대와 달랐어요 ${s.votes.doubts}명`}</p>
      {!s.open && <p className="status-tone warn"><Icon name="alert" size={18} />영업 자료에 없는 곳이라 손님에게 보이지 않아요. 문을 닫았거나 옮겼을 수 있어요.</p>}
      {s.certified && <p className="status-tone good"><Icon name="check" size={18} />인증 식당 목록에 있어 이 코너에는 보이지 않아요.</p>}
      {warnings.map((w) => <p key={w} className="status-tone warn"><Icon name="alert" size={18} />{w} 광고일 수 있어요.</p>)}

      {s.picks.length > 0 && (
        <ul className="tool-quotes">
          {s.picks.map((p) => (
            <li key={p.id} className={p.hidden ? 'off' : ''}>
              <span><q>{p.line}</q><small>{p.tags.map((t) => TAGS[t]).join(', ')} · {dayText(p.on)} 추천{p.joined && ` · ${dayText(p.joined)} 가입`}</small></span>
              <Button size="sm" variant="ghost" disabled={busy} aria-label={`소개 ${p.hidden ? '보이기' : '숨기기'}: ${p.line}`} onClick={() => run(() => AdminApi.hideLocalLine(p.id, !p.hidden), p.hidden ? '소개를 다시 보입니다.' : '소개를 숨겼습니다.')}>{p.hidden ? '보이기' : '숨기기'}</Button>
            </li>
          ))}
        </ul>
      )}

      {view !== 'gathering' && s.open && !s.certified && <Penalty check={s.check} result={penalty} />}
      {view === 'shown' && (
        <form onSubmit={saveMenu}>
          {menuField}
          <p className="tool-hint">비워 두면 손님에게 {s.biz_type ? `'${s.biz_type}'처럼 ` : ''}업종만 보여요.</p>
          <div className="admin-actions"><Button type="submit" block disabled={busy || menu.trim() === (s.main_menu ?? '')}>메뉴 저장</Button></div>
        </form>
      )}
      {canShow && penalty !== 'found' && (
        <>
          {menuField}
          <p className="tool-hint">의심스러우면 소개하지 마세요.{penalty !== 'clear' && ' 처분이 있어도 소개하지 마세요. '}{penalty !== 'clear' && <a href={PENALTY_URL} target="_blank" rel="noopener noreferrer">식품안전나라에서 행정처분 찾기</a>}</p>
          {penalty !== 'clear' && <label className="tool-check"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} /><span>가게 이름과 주소로 찾아봤고, 공개된 행정처분이 없었어요.</span></label>}
        </>
      )}
      {view !== 'gathering' && (
        <div className="admin-actions">
          {s.status !== 'hidden' && <Button variant="ghost" block disabled={busy} onClick={async () => (await confirm(`${s.store_name}을(를) ${s.status === 'shown' ? '내릴까요?' : '소개하지 않을까요?'}\n내린 곳에서 다시 볼 수 있어요.`)) && run(() => AdminApi.decideLocal(s.id, false), s.status === 'shown' ? '식당을 내렸습니다.' : '소개하지 않기로 했습니다.')}>{s.status === 'shown' ? '내리기' : '소개하지 않음'}</Button>}
          {canShow && penalty !== 'found' && <Button block disabled={busy || (penalty !== 'clear' && !checked)} onClick={() => run(() => AdminApi.decideLocal(s.id, true, menu, checked), '동네 손맛에 소개했습니다.')}>{again ? '계속 소개' : '소개하기'}</Button>}
        </div>
      )}
    </article>
  )
}

/** 영업 중인 식당 자료(JSON). 새 자료에 없는 곳은 문을 닫은 것으로 보고 지운다 */
function Licenses({ asOf, total, onDone }) {
  const toast = useToast()
  const fileRef = useRef(null)
  const [sent, setSent] = useState(null)
  const upload = async (file) => {
    if (!file) return
    setSent(0)
    try {
      const data = await file.text().then(JSON.parse).catch(() => null)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data?.as_of) || !data.stores?.length) throw new Error('영업 자료 파일이 아닙니다. 받은 JSON 파일을 그대로 골라 주세요.')
      for (let i = 0; i < data.stores.length; i += CHUNK) {
        await AdminApi.loadLicenses(data.stores.slice(i, i + CHUNK), data.as_of)
        setSent(Math.min(1, (i + CHUNK) / data.stores.length))
      }
      const gone = await AdminApi.finishLicenses(data.as_of, data.stores.length)
      toast.success(`${count(data.stores.length)}곳을 올렸습니다.${gone ? ` 새 자료에 없는 ${count(gone)}곳은 지웠습니다.` : ''}`)
    } catch (e) {
      toast.error(e.message)
    } finally {
      setSent(null)
      fileRef.current.value = ''
      onDone()
    }
  }
  return (
    <Card title="영업 중인 식당 자료" sub={asOf ? `${dayText(asOf)} 기준 ${count(total)}곳` : '아직 올린 자료가 없어요'} wide>
      <p className="tool-hint">손님은 이 자료에 있는 식당만 추천할 수 있어요. 한 달에 한 번 새 자료를 올리면 문을 닫은 식당이 소개에서 빠져요.</p>
      <input ref={fileRef} type="file" accept=".json,application/json" hidden aria-label="영업 자료 파일" onChange={(e) => upload(e.target.files[0])} />
      <div className="admin-actions"><Button variant="ghost" disabled={sent !== null} onClick={() => fileRef.current.click()}>{sent === null ? '자료 파일 올리기' : `올리는 중 ${Math.round(sent * 100)}%`}</Button></div>
    </Card>
  )
}

export default function AdminLocal() {
  const queryClient = useQueryClient()
  const [view, setView] = useState('ready')
  const { data, isError, error, isFetching, dataUpdatedAt, refetch } = useQuery({ queryKey: ['admin', 'local', view], queryFn: () => AdminApi.getLocal(view), staleTime: 0 })
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['admin'] }), queryClient.invalidateQueries({ queryKey: ['local'] })])
  return (
    <>
      <AdminPageHead title="손님 추천" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        <div className="usage-bar-top">
          <div className="usage-seg" role="group" aria-label="상태">
            {VIEWS.map(([key, name]) => <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>{name}</button>)}
          </div>
        </div>
        {isError && !data ? (
          <EmptyState title="추천 식당을 불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !data ? <div className="ow-loading">불러오는 중…</div> : (
          <>
            {data.rows.length ? (
              <div className="tool-items">{data.rows.map((s) => <Item key={s.id} item={s} view={view} onDone={refresh} />)}</div>
            ) : <EmptyState title={EMPTY[view]} description={view === 'ready' ? '손님 3명이 추천했거나, 소개한 뒤 기대와 달랐다는 의견이 모인 곳이 여기에 나와요.' : undefined} />}
            <Licenses asOf={data.as_of} total={data.licensed} onDone={refresh} />
          </>
        )}
      </main>
    </>
  )
}
