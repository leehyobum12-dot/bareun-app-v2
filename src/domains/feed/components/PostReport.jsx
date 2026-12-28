// 소식 신고 창. 사람이 찍힌 사진은 회원이 신고하면 바로 가리고 관리자가 확인한다
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { useModalA11y } from '@/shared/hooks/useModalA11y'
import { tr } from '@/core/i18n'
import { FeedApi } from '../api/feed.api'
import { REPORT_REASONS } from '../lib/post'
import '@/domains/support/components/support.css'

export default function PostReport({ post, storeId, onClose }) {
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const sheetRef = useRef(null)
  const closeRef = useRef(null)
  useModalA11y(sheetRef, onClose, { initialFocusRef: closeRef })
  const [reason, setReason] = useState(null)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const hidden = await FeedApi.report(post.id, reason, body)
      if (hidden) queryClient.invalidateQueries({ queryKey: ['feed'] })
      toast.success(hidden ? tr('소식을 먼저 가렸어요. 관리자가 확인할게요.') : tr('알려 주셔서 고맙습니다. 관리자가 확인할게요.'))
      onClose()
    } catch (err) {
      toast.error(err.message)
      setBusy(false)
    }
  }
  return (
    <div className="legal-overlay" onClick={(e) => { e.stopPropagation(); onClose() }}>
      <form className="legal-sheet" ref={sheetRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="post-report-title" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="legal-head">
          <h2 id="post-report-title">{tr('소식에 어떤 문제가 있나요?')}</h2>
          <button type="button" ref={closeRef} className="legal-close" aria-label={tr('닫기')} onClick={onClose}><Icon name="close" size={22} /></button>
        </div>
        <div className="legal-body support-body">
          <div className="support-reasons" role="group" aria-label={tr('신고 이유')}>
            {REPORT_REASONS.map(([key, name]) => (
              <button type="button" key={key} className={`chip ${reason === key ? 'on' : ''}`} aria-pressed={reason === key} onClick={() => setReason(key)}>{tr(name)}</button>
            ))}
          </div>
          <div>
            <label className="label" htmlFor="post-report-body">{tr('자세한 내용')} {reason === 'etc' ? <span className="req">*</span> : tr('(선택)')}</label>
            <textarea id="post-report-body" className="textarea" rows={3} maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <p className="support-privacy">{tr('고른 항목과 적은 내용은 신고를 처리하는 데만 쓰고, 처리한 뒤 1년이 지나면 지웁니다. 사장님에게는 누가 신고했는지 알리지 않아요.')}</p>
          <button type="button" className="support-link" onClick={() => navigate(`/help?kind=rights&store=${storeId}`)}>{tr('내 사진이나 글이 허락 없이 쓰였나요?')}</button>
        </div>
        <Button type="submit" size="lg" block disabled={busy || !reason || (reason === 'etc' && !body.trim())}>{busy ? tr('보내는 중…') : tr('보내기')}</Button>
      </form>
    </div>
  )
}
