// 사장님 신청이 진짜인지 확인하는 세 가지: 국세청 조회, 가게로 전화, 정부 인증 명단 대조.
// 셋을 마쳐야 승인된다. 막는 것은 DB(approve_restaurant)이고 여기서는 남은 일을 보여 준다.
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { formatPhoneNumber } from '@/core/utils/formatters'
import { CERT_KEY_TO_NAME } from '@/shared/constants/cert'
import { AdminApi, reviewChecksQuery } from '../api/admin.api'

const NTS = {
  match: { ok: true, label: '맞음', text: '세 가지가 국세청 정보와 맞고 지금 영업 중입니다.' },
  mismatch: { label: '맞지 않음', text: '번호, 이름, 개업일 가운데 맞지 않는 것이 있습니다. 사업자등록증 사진과 견주어 보고, 다르면 반려해 주세요. 새로 연 가게는 국세청에 나오기까지 1~2일 걸릴 수 있습니다.' },
  suspended: { label: '휴업', text: '정보는 맞지만 휴업 중인 사업자입니다.' },
  closed: { label: '폐업', text: '정보는 맞지만 폐업한 사업자입니다.' },
}

const when = (time) => new Date(time).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })

function Check({ title, ok, bad, label, children }) {
  return (
    <li>
      <h3>{title}<span className={ok ? 'ok' : bad ? 'bad' : undefined}>{label}</span></h3>
      {children}
    </li>
  )
}

export default function ReviewChecks({ item, onReady }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const query = reviewChecksQuery(item)
  const { data, isError, refetch } = useQuery(query)
  const [busy, setBusy] = useState('')
  const [phone, setPhone] = useState('')
  const [phoneFrom, setPhoneFrom] = useState('')
  const [certFrom, setCertFrom] = useState('')

  const ready = data?.missing.length === 0
  useEffect(() => { onReady(item.id, ready) }, [item.id, ready, onReady])

  if (isError) {
    return <div className="admin-certs"><p role="alert">확인 상태를 불러오지 못했습니다.</p><Button variant="ghost" block onClick={() => refetch()}>다시 불러오기</Button></div>
  }
  if (!data) return <p className="admin-hint" role="status">확인 상태를 불러오는 중…</p>

  const act = async (kind, work) => {
    setBusy(kind)
    try {
      await work()
    } catch (e) {
      toast.error(e.message)
    }
    await queryClient.invalidateQueries({ queryKey: query.queryKey })
    setBusy('')
  }
  const confirm = (kind, from, number) => act(kind, () => AdminApi.confirmReview(item, { kind, from, phone: number }))

  const nts = NTS[data.nts_result]
  const listed = data.has_certs && data.unlisted.length === 0
  const sameName = data.list.filter((s) => s.same_name)
  const others = data.list.filter((s) => !s.same_name)

  return (
    <ul className="review-checks" aria-label="승인 전 확인">
      <Check title="1. 국세청 조회" ok={nts?.ok} bad={nts && !nts.ok} label={nts?.label ?? '아직'}>
        <dl>
          <dt>대표자</dt><dd>{data.owner_name ?? '없음'}</dd>
          <dt>개업일</dt><dd>{data.opened_on ?? '없음'}</dd>
        </dl>
        {nts ? <p>{nts.text} ({when(data.nts_checked_at)} 조회)</p> : <p>서류가 들어오면 10분 안에 저절로 조회해요. 그 전에 사업자등록증 사진의 번호, 이름, 개업일이 위와 같은지 봐 주세요.</p>}
        {data.same_number.length > 0 && <p className="admin-missing">이 번호로 이미 승인된 가게가 있습니다: {data.same_number.join(', ')}. 남의 서류가 아닌지 확인해 주세요.</p>}
        {!nts?.ok && (
          <Button variant="ghost" block disabled={Boolean(busy)} onClick={() => act('nts', () => AdminApi.checkBusiness(item.id))}>
            {busy === 'nts' ? '국세청에 묻는 중…' : nts ? '다시 조회하기' : '국세청에 조회하기'}
          </Button>
        )}
      </Check>

      <Check title="2. 가게로 전화" ok={Boolean(data.phone_checked_at)} label={data.phone_checked_at ? '확인함' : '아직'}>
        {data.phone_checked_at ? (
          <p>{data.phone_number} · {data.phone_from}에서 찾은 번호 ({when(data.phone_checked_at)})</p>
        ) : (
          <>
            <p>&ldquo;바른인증식당에 가게 등록을 신청하셨나요?&rdquo;라고 묻고, 대표자 이름도 함께 확인해 주세요.</p>
            {data.phones.map((number) => (
              <div key={number} className="review-form">
                <a className="review-call" href={`tel:${number}`}><Icon name="phone" size={18} />{number}</a>
                <Button variant="ghost" block disabled={Boolean(busy)} onClick={() => confirm('phone', '공공데이터', number)}>
                  통화해서 확인했어요
                </Button>
              </div>
            ))}
            {data.phones.length === 0 && (
              <form className="review-form" onSubmit={(e) => { e.preventDefault(); confirm('phone', phoneFrom, phone) }}>
                <p className="admin-missing">공공데이터에 이 가게의 번호가 없습니다. 지도 앱이나 시청에서 직접 찾아 전화해 주세요. 신청서에 적힌 번호는 신청한 사람의 번호일 수 있어 쓰지 않습니다.</p>
                <div>
                  <label className="label" htmlFor={`phone-${item.id}`}>전화한 번호</label>
                  <input id={`phone-${item.id}`} className="input" type="tel" placeholder="예) 064-123-4567" value={phone} onChange={(e) => setPhone(formatPhoneNumber(e.target.value))} />
                </div>
                <div>
                  <label className="label" htmlFor={`phone-from-${item.id}`}>번호를 찾은 곳</label>
                  <input id={`phone-from-${item.id}`} className="input" placeholder="예) 카카오맵" maxLength={100} value={phoneFrom} onChange={(e) => setPhoneFrom(e.target.value)} />
                </div>
                <Button type="submit" variant="ghost" block disabled={Boolean(busy) || !phone || phoneFrom.trim().length < 2}>통화해서 확인했어요</Button>
              </form>
            )}
          </>
        )}
      </Check>

      <Check title="3. 인증 명단 대조" ok={!data.has_certs || listed || Boolean(data.cert_checked_at)}
        label={!data.has_certs ? '볼 것 없음' : listed ? '명단에 있음' : data.cert_checked_at ? '확인함' : '명단에 없음'}>
        {!data.has_certs ? (
          <p>새로 낸 증명서가 없습니다. 지금 있는 마크는 정부 명단에서 온 것입니다.</p>
        ) : listed ? (
          <p>주소와 이름이 같은 가게가 정부 명단에 있습니다: {sameName.map((s) => s.certs.join(', ')).join(', ')}</p>
        ) : (
          <>
            <p>명단에서 찾지 못한 증명서: <b>{data.unlisted.map((key) => CERT_KEY_TO_NAME[key]).join(', ')}</b></p>
            {others.length > 0 && (
              <>
                <p>같은 주소에 있는 다른 이름:</p>
                <ul className="review-list">{others.map((s) => <li key={s.store_name}>{s.store_name} ({s.certs.join(', ')})</li>)}</ul>
              </>
            )}
            {data.cert_checked_at ? (
              <p>{data.cert_from}에서 확인함 ({when(data.cert_checked_at)})</p>
            ) : (
              <form className="review-form" onSubmit={(e) => { e.preventDefault(); confirm('cert', certFrom) }}>
                <div>
                  <label className="label" htmlFor={`cert-from-${item.id}`}>직접 확인한 곳</label>
                  <input id={`cert-from-${item.id}`} className="input" placeholder="예) 제주시청 위생관리과 전화" maxLength={100} value={certFrom} onChange={(e) => setCertFrom(e.target.value)} />
                </div>
                <Button type="submit" variant="ghost" block disabled={Boolean(busy) || certFrom.trim().length < 2}>인증을 받은 가게가 맞아요</Button>
              </form>
            )}
          </>
        )}
      </Check>
    </ul>
  )
}
