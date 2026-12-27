// 식당 상세에서 여는 '정보가 달라요' 창
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { SupportApi } from '../api/support.api'
import { formatPhoneNumber } from '@/core/utils/formatters'
import { isPhone } from '@/core/security/validators'
import { MAX_BODY, REASONS } from '../lib/feedback'
import './support.css'
import { storeName, tr } from '@/core/i18n'

export default function StoreReport({ store, about = null, onClose }) {
  const toast = useToast()
  const navigate = useNavigate()
  const sheetRef = useRef(null)
  const closeRef = useRef(null)
  useModalA11y(sheetRef, onClose, { initialFocusRef: closeRef })
  const [reason, setReason] = useState(about ? 'etc' : null)
  const [body, setBody] = useState(about === 'event' ? '[사장님 행사] ' : about ? '[사장님 소식] ' : '')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const fixing = reason === 'phone'
  // 번호가 없는 식당에는 지울 번호도 없다
  const reasons = REASONS.report.filter(([key]) => key !== 'phone_off' || store.phone)

  const submit = async (e) => {
    e.preventDefault()
    if (fixing && !isPhone(phone)) return toast.error(tr('새 번호를 확인해 주세요. (예: 064-123-4567)'))
    setBusy(true)
    try {
      await SupportApi.send({ kind: 'report', reason, body: fixing && phone ? `새 번호: ${phone}\n${body}` : body, storeId: store.id })
      toast.success(tr('알려 주셔서 고맙습니다. 확인하고 고칠게요.'))
      onClose()
    } catch (err) {
      toast.error(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="legal-overlay" onClick={onClose}>
      <form className="legal-sheet" ref={sheetRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="report-title"
        onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="legal-head">
          <h2 id="report-title">{about === 'event' ? tr('행사에 어떤 문제가 있나요?') : about ? tr('소식에 어떤 문제가 있나요?') : tr('어떤 정보가 다른가요?')}</h2>
          <button type="button" ref={closeRef} className="legal-close" aria-label={tr('닫기')} onClick={onClose}><Icon name="close" size={22} /></button>
        </div>
        <div className="legal-body support-body">
          <p className="support-store">{storeName(store.store_name)}</p>
          {!about && (
            <div className="support-reasons" role="group" aria-label={tr('다른 정보')}>
              {reasons.map(([key, name]) => (
                <button type="button" key={key} className={`chip ${reason === key ? 'on' : ''}`} aria-pressed={reason === key} onClick={() => setReason(key)}>{tr(name)}</button>
              ))}
            </div>
          )}
          {fixing && (
            <div>
              <label className="label" htmlFor="report-phone">{tr('새 번호')} {tr('(선택)')}</label>
              <input id="report-phone" className="input" type="tel" inputMode="tel" autoComplete="off" maxLength={14} value={phone}
                onChange={(e) => setPhone(formatPhoneNumber(e.target.value))} placeholder="064-123-4567" />
            </div>
          )}
          {(fixing || reason === 'phone_off') && store.phone && (
            <p className="support-hint">
              {reason === 'phone_off' && `${tr('가게 사장님이 요청하실 때 골라 주세요.')} `}{tr('보내면 확인할 때까지 이 식당의 번호를 가려 둘 수 있어요.')}
            </p>
          )}
          <div>
            <label className="label" htmlFor="report-body">{tr('자세한 내용')}{' '}{reason === 'etc' ? <span className="req">*</span> : tr('(선택)')}</label>
            <textarea id="report-body" className="textarea" rows={3} maxLength={MAX_BODY - 30} value={body} onChange={(e) => setBody(e.target.value)}
              placeholder={fixing ? tr('예) 전화했더니 다른 곳이 받았어요') : reason === 'phone_off' ? tr('예) 사장입니다. 번호를 공개하고 싶지 않아요') : tr('예) 저녁 8시에 문을 닫아요')} />
          </div>
          <p className="support-privacy">
            {tr('고른 항목과 적은 내용을 식당 정보를 고치는 데만 쓰고, 처리한 뒤 1년이 지나면 지웁니다. 내 이름과 내 전화번호, 건강 정보는 적지 말아 주세요.')}
          </p>
          <button type="button" className="support-link" onClick={() => navigate(`/help?kind=rights&store=${store.id}`)}>
            {tr('내 사진이나 글이 허락 없이 쓰였나요?')}
          </button>
        </div>
        <Button type="submit" size="lg" block disabled={busy || !reason || (reason === 'etc' && !body.replace('[사장님 소식]', '').trim())}>{busy ? tr('보내는 중…') : tr('보내기')}</Button>
      </form>
    </div>
  )
}
