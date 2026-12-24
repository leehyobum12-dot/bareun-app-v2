// 어디에서 뽑을지. 처음에는 홈에서 보던 곳을 따른다
import { useCallback, useEffect, useState } from 'react'
import { useToast } from '@/shared/ui/ToastProvider'
import { alreadyAllowed, getCurrentPosition } from '@/core/utils/geo'
import { useFilterStore } from '@/domains/restaurant/stores/filterStore'
import { useDrawStore } from '../stores/drawStore'

export function useDrawArea() {
  const { area, setArea } = useDrawStore()
  const { scope, recent } = useFilterStore()
  const toast = useToast()
  const [locating, setLocating] = useState(false)

  /** 위치를 한 번 읽고 내 주변에서 뽑는다. 읽지 못하면 고른 곳을 지키고 false */
  const goNear = useCallback(async () => {
    const before = useDrawStore.getState().area
    setLocating(true)
    try {
      const at = await getCurrentPosition()
      if (useDrawStore.getState().area !== before) return false // 기다리는 동안 다른 곳을 골랐다
      setArea({ kind: 'near', at })
      return true
    } catch (e) {
      toast.error(e.message)
      return false
    } finally {
      setLocating(false)
    }
  }, [setArea, toast])

  const [asking, setAsking] = useState(false) // 어디에서 뽑을지 물어야 하는지
  useEffect(() => {
    if (area) return
    const first = scope?.kind === 'region' ? scope : recent[0]
    const fallBack = () => (first ? setArea({ kind: 'region', province: first.province, sigungu: first.sigungu }) : setAsking(true))
    if (scope?.kind !== 'near') { fallBack(); return }
    // 권한을 묻는 창이 갑자기 뜨지 않게, 이미 허용한 기기에서만 위치를 읽는다
    alreadyAllowed().then((ok) => ok && goNear()).then((ok) => { if (!ok && !useDrawStore.getState().area) fallBack() })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return { area, setArea, goNear, locating, asking: asking && !area }
}
