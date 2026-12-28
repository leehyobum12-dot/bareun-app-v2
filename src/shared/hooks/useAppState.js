import { useQuery } from '@tanstack/react-query'
import { rpc } from '@/core/lib/api'
import { tr } from '@/core/i18n'

const NONE = { notices: [], off: {} }
export const appStateQuery = () => ({ queryKey: ['app-state'], queryFn: () => rpc('app_state', {}, tr('공지를 불러오지 못했습니다.')) })

/**
 * 관리자가 올린 공지와 꺼 둔 기능. 5분 동안 같은 값을 쓴다.
 * 불러오지 못하면 공지 없이 모두 켜진 것으로 본다. 꺼 둔 기능은 서버도 막는다.
 * off: { chat: '손님에게 보일 말' } 꺼 둔 기능만 들어 있다
 */
export function useAppState() {
  const { data } = useQuery(appStateQuery())
  return data ?? NONE
}
