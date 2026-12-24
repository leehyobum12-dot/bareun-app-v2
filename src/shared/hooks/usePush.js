import { useEffect, useState } from 'react'
import { disablePush, getPushState, requestPushPermission } from '@/core/lib/push'
import { useToast } from '@/shared/ui/ToastProvider'
import { tr } from '@/core/i18n'

const PUSH_ERROR = {
  unsupported: '이 기기나 브라우저에서는 알림을 지원하지 않습니다.',
  denied: '알림 권한이 꺼져 있습니다. 브라우저 설정에서 허용해 주세요.',
  'no-user': '로그인이 만료되었습니다. 다시 로그인해 주세요.',
}

/** 이 기기의 알림 켜기·끄기. 결과는 토스트로 알려 준다 */
export function usePush() {
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  useEffect(() => {
    getPushState().then((s) => setOn(s === 'on')).catch(() => {})
  }, [])

  const toggle = async () => {
    if (busy) return
    setBusy(true)
    try {
      if (on) {
        await disablePush()
        setOn(false)
        toast.success(tr('알림을 껐습니다.'))
      } else {
        const r = await requestPushPermission()
        if (r.ok) { setOn(true); toast.success(tr('알림을 켰습니다.')) }
        else toast.error(tr(PUSH_ERROR[r.reason] ?? '알림을 켜지 못했습니다. 잠시 후 다시 시도해 주세요.'))
      }
    } catch (e) {
      console.error('[usePush] 알림 설정 실패:', e)
      toast.error(tr('알림 설정을 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.'))
    } finally {
      setBusy(false)
    }
  }

  return { on, busy, toggle }
}
