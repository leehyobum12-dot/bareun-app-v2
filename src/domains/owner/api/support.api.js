// 지원사업·혜택 (supabase/sql/support_programs.sql)
import { rpc } from '@/core/lib/api'

export const SupportApi = {
  get: (sido) => rpc('open_support_programs', { p_sido: sido }, '지원사업을 불러오지 못했습니다.'),
}
