// 신고하는 창. 고른 메시지만 운영자에게 간다
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import { useToast } from '@/shared/ui/ToastProvider'
import { newId } from '@/shared/utils/id'
import { storeName, tr } from '@/core/i18n'
import { FriendsApi } from '../api/friends.api'
import { useFriendAction } from '../hooks/useFriends'
import { REASONS, dayOf, timeOf } from '../lib/friends'
import Sheet from './Sheet'

const RECENT = 30
const MAX = 20

export default function ReportSheet({ friend, name, messages, onClose, onDone }) {
  const toast = useToast()
  const [id] = useState(newId)
  const [reason, setReason] = useState(null)
  const [picked, setPicked] = useState([])
  const [note, setNote] = useState('')
  const [block, setBlock] = useState(true)
  const theirs = messages.filter((m) => !m.mine).slice(-RECENT).reverse()
  const send = useFriendAction(async () => {
    await FriendsApi.report({ id, friend, reason, note: note.trim(), messages: picked })
    if (block) await FriendsApi.block(friend)
  }, () => {
    toast.success(tr('신고를 받았어요. 확인한 뒤 결과를 알려 드릴게요.'))
    onDone(block)
  })
  const toggle = (m) => setPicked(picked.includes(m) ? picked.filter((p) => p !== m) : [...picked, m])
  const ready = reason && (picked.length > 0 || note.trim())
  return (
    <Sheet title={tr('{name} 님 신고', { name })} onClose={onClose}>
      <fieldset className="fr-choices">
        <legend>{tr('어떤 일이 있었나요?')}</legend>
        {Object.entries(REASONS).map(([key, label]) => (
          <label key={key} className="fr-check"><input type="radio" name="fr-reason" checked={reason === key} onChange={() => setReason(key)} />{tr(label)}</label>
        ))}
      </fieldset>
      {theirs.length > 0 && (
        <fieldset className="fr-choices">
          <legend>{tr('함께 보낼 메시지')}</legend>
          <p className="fr-hint">{tr('고른 메시지만 운영자가 볼 수 있어요. {MAX}개까지 고를 수 있어요.', { MAX })}</p>
          <div className="fr-pick">
            {theirs.map((m) => (
              <label key={m.id} className="fr-check">
                <input type="checkbox" checked={picked.includes(m.id)} disabled={picked.length >= MAX && !picked.includes(m.id)} onChange={() => toggle(m.id)} />
                <span>{m.text ?? storeName(m.name)}<small>{dayOf(m.at)} {timeOf(m.at)}</small></span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="label" htmlFor="fr-note">{tr('더 알려 줄 것')}</label>
      <textarea id="fr-note" className="textarea" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      <label className="fr-check"><input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} />{tr('{name} 님 차단하기', { name })}</label>
      <p className="fr-hint">{tr('차단하면 서로 메시지와 초대를 보낼 수 없어요. 상대에게는 알리지 않아요.')}</p>
      <Button size="lg" block disabled={!ready || send.isPending} onClick={() => send.mutate()}>{tr('신고 보내기')}</Button>
    </Sheet>
  )
}
