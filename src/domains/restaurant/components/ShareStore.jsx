// 가게 상세: 가족·친구에게 보내기. 휴대폰은 카카오톡 같은 앱을 고르는 창이 뜨고, 없으면 링크를 복사한다
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { publicUrl, shareLink } from '@/domains/picks/lib/share'
import { storeName, tr } from '@/core/i18n'

/** button이면 아래 단추 줄에, 아니면 조용한 줄 목록에 놓는다 */
export default function ShareStore({ store, address, button = false }) {
  const [said, setSaid] = useState(null)
  const url = publicUrl(`/r/${store.id}`)
  const send = async () => {
    const result = await shareLink({ title: storeName(store.store_name), text: `${storeName(store.store_name)}\n${address}`, url })
    setSaid(result === 'copied' ? tr('링크를 복사했어요. 카카오톡에 붙여 넣어 보내세요.') : result === 'failed' ? `${tr('이 링크를 길게 눌러 복사해 주세요.')} ${url}` : null)
  }
  return (
    <>
      {button
        ? <Button size="lg" variant="ghost" onClick={send}><Icon name="share" size={20} />{tr('보내기')}</Button>
        : <button type="button" onClick={send}><Icon name="share" size={22} /><span>{tr('보내기')}</span><Icon name="chevron-right" size={18} /></button>}
      <p className="rd-share-said" role="status" hidden={!said}>{said}</p>
    </>
  )
}
