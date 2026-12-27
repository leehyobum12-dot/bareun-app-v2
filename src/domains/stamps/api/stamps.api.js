import { rpc } from '@/core/lib/api'
import { tr } from '@/core/i18n'

export const StampsApi = {
  /** 저장한 식당(kind가 붙음), 같이 고르기에 담은 식당, 다녀온 식당, 최근 기록 30개. 모양은 supabase/sql/save_kinds.sql의 my_stamps */
  mine: () => rpc('my_stamps', {}, tr('저장한 식당과 기록을 불러오지 못했습니다.')),
  /** kind: 'regular' | 'wish' | 'together' (lib/kinds.js) */
  keep: (storeId, kind, on) => rpc('keep_store', { p_store: storeId, p_kind: kind, p_on: on }, tr('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  visit: (storeId) => rpc('add_visit', { p_store: storeId }, tr('기록하지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  /** 한 달 일기. month는 그 달의 아무 날, 없으면 이번 달. 모양은 supabase/sql/visit_diary.sql의 my_diary */
  diary: (month) => rpc('my_diary', month ? { p_month: month } : {}, tr('기록을 불러오지 못했어요')),
  writeDiary: ({ id, feeling, memo }) => rpc('write_diary', { p_id: id, p_feeling: feeling, p_memo: memo }, tr('일기를 남기지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  removeVisit: (id) => rpc('remove_visit', { p_id: id }, tr('지우지 못했습니다. 잠시 후 다시 시도해 주세요.')),
}
