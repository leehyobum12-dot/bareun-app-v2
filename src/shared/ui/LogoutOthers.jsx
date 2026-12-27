// 지금 기기만 남기고 모든 곳에서 로그아웃
import { useState } from 'react'
import { run } from '@/core/lib/api'
import { supabase } from '@/core/lib/supabase'
import { tr } from '@/core/i18n'
import { useToast } from './ToastProvider'
import Button from './Button'
import Icon from './Icon'
import { useConfirm } from '@/shared/ui/ConfirmProvider'

/** row: 마이페이지 목록의 한 줄로 보여 준다. onDone: 로그아웃시킨 뒤에 할 일 */
export default function LogoutOthers({ row = false, onDone }) {
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const logoutOthers = async () => {
    if (!(await confirm(tr('이 기기만 남기고 모두 로그아웃할까요?')))) return
    setBusy(true)
    try {
      await run(supabase.auth.signOut({ scope: 'others' }), tr('로그아웃하지 못했습니다. 잠시 후 다시 시도해 주세요.'))
      toast.success(tr('다른 기기에서 로그아웃했어요. 열려 있던 화면은 1시간 안에 닫힙니다.'))
      onDone?.()
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  const label = busy ? tr('로그아웃하는 중…') : tr('다른 기기 모두 로그아웃')
  if (row) return <button type="button" className="mp-menu-row" onClick={logoutOthers} disabled={busy}><Icon name="smartphone" size={22} /><strong>{label}</strong></button>
  return <Button variant="ghost" onClick={logoutOthers} disabled={busy}>{label}</Button>
}
