// 초대 링크를 만들어 보내는 창. 받을 사람은 카카오톡 같은 앱에서 고르므로 우리는 주소록을 받지 않는다
import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { ListWait } from '@/shared/ui/loading/Loading'
import { useToast } from '@/shared/ui/ToastProvider'
import { publicUrl } from '@/domains/picks/lib/share'
import { tr } from '@/core/i18n'
import { FriendsApi } from '../api/friends.api'
import { invitePath } from '../lib/friends'
import Sheet from './Sheet'

export default function InviteSheet({ name, onClose }) {
  const toast = useToast()
  const [manual, setManual] = useState(false)
  const { mutate, data: id, error } = useMutation({ networkMode: 'always', mutationFn: FriendsApi.makeInvite })
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    mutate()
  }, [mutate])

  const url = id && publicUrl(invitePath(id))
  const text = tr('{name} 님이 바른인증식당 친구로 초대했어요. 같이 갈 식당을 주고받아요.', { name })
  const share = async () => {
    try {
      await navigator.share({ text, url })
      onClose()
    } catch (e) {
      if (e.name !== 'AbortError') await copy()
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`)
      toast.success(tr('링크를 복사했어요. 카카오톡에 붙여 넣어 보내세요.'))
    } catch {
      setManual(true)
    }
  }
  const canShare = Boolean(navigator.share)
  return (
    <Sheet title={tr('친구 초대')} onClose={onClose}>
      {error ? <p role="alert">{error.message}</p> : !id ? <ListWait /> : (
        <>
          <figure className="fr-preview"><figcaption>{tr('이렇게 보내져요')}</figcaption><p>{text}</p></figure>
          <ul className="fr-notes">
            <li>{tr('내 별명만 보여요. 이메일과 이름은 보이지 않아요.')}</li>
            <li>{tr('링크 하나로 한 명만 친구가 돼요. 7일 뒤에 닫혀요.')}</li>
            <li>{tr('카카오로 가입했든 구글로 가입했든 친구가 될 수 있어요.')}</li>
            <li>{tr('초대해도 포인트나 상품은 없어요. 같이 먹을 친구에게만 보내 주세요.')}</li>
          </ul>
          {manual && <label className="fr-manual">{tr('이 링크를 길게 눌러 복사해 주세요.')}<input className="input" readOnly value={url} onFocus={(e) => e.target.select()} /></label>}
          <div className="fr-stack">
            {canShare && <Button size="lg" className="fr-kakao" onClick={share}><Icon name="share" size={20} />{tr('카카오톡이나 다른 앱으로 보내기')}</Button>}
            <Button size="lg" variant={canShare ? 'ghost' : 'primary'} onClick={copy}>{tr('링크 복사')}</Button>
          </div>
        </>
      )}
    </Sheet>
  )
}
