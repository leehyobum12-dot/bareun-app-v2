// 식당 상세에서 여는 '정보가 달라요' 창
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { SupportApi } from '../api/support.api'
import { MAX_BODY, REASONS } from '../lib/feedback'
import './support.css'
import { storeName, tr } from '@/core/i18n'

export default function StoreReport({ store, news = false, onClose }) {
  const toast = useToast()
  const navigate = useNavigate()
  const sheetRef = useRef(null)
  const closeRef = useRef(null)
  useModalA11y(sheetRef, onClose, { initialFocusRef: closeRef })
  const [reason, setReason] = useState(news ? 'etc' : null)
  const [body, setBody] = useState(news ? '[사장님 소식] ' : '')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await SupportApi.send({ kind: 'report', reason, body, storeId: store.id })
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
          <h2 id="report-title">{news ? tr('소식에 어떤 문제가 있나요?') : tr('어떤 정보가 다른가요?')}</h2>
          <button type="button" ref={closeRef} className="legal-close" aria-label={tr('닫기')} onClick={onClose}><Icon name="close" size={22} /></button>
        </div>
        <div className="legal-body support-body">
          <p className="support-store">{storeName(store.store_name)}</p>
          {!news && (
            <div className="support-reasons" role="group" aria-label={tr('다른 정보')}>
              {REASONS.report.map(([key, name]) => (
                <button type="button" key={key} className={`chip ${reason === key ? 'on' : ''}`} aria-pressed={reason === key} onClick={() => setReason(key)}>{tr(name)}</button>
              ))}
            </div>
          )}
          <div>
            <label className="label" htmlFor="report-body">{tr('자세한 내용')}{' '}{reason === 'etc' ? <span className="req">*</span> : tr('(선택)')}</label>
            <textarea id="report-body" className="textarea" rows={3} maxLength={MAX_BODY} value={body} onChange={(e) => setBody(e.target.value)}
              placeholder={tr('예) 전화번호가 064-123-4567로 바뀌었어요')} />
          </div>
          <p className="support-privacy">
            {tr('고른 항목과 적은 내용을 식당 정보를 고치는 데만 쓰고, 처리한 뒤 1년이 지나면 지웁니다. 이름, 전화번호, 건강 정보는 적지 말아 주세요.')}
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
