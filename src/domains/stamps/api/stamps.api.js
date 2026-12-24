import { rpc } from '@/core/lib/api'
import { tr } from '@/core/i18n'

export const StampsApi = {
  /** 저장한 식당, 다녀온 식당, 최근 기록 30개. 모양은 supabase/sql/member_stamps.sql의 my_stamps */
  mine: () => rpc('my_stamps', {}, tr('저장한 식당과 기록을 불러오지 못했습니다.')),
  save: (storeId, saved) => rpc('save_store', { p_store: storeId, p_saved: saved }, tr('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  visit: (storeId) => rpc('add_visit', { p_store: storeId }, tr('기록하지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  removeVisit: (id) => rpc('remove_visit', { p_id: id }, tr('지우지 못했습니다. 잠시 후 다시 시도해 주세요.')),
}
