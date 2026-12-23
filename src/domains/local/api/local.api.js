import { rpc } from '@/core/lib/api'

// 모양과 규칙은 supabase/sql/local_picks.sql
export const LocalApi = {
  /** 소개 중인 식당. 비회원도 본다. 순서는 추천 수와 상관없이 날마다 바뀐다 */
  list: () => rpc('local_list', {}, '동네 손맛을 불러오지 못했습니다.'),
  find: (query) => rpc('local_find', { p_query: query }, '식당을 찾지 못했습니다. 잠시 후 다시 시도해 주세요.'),
  mine: () => rpc('my_local', {}, '추천한 식당을 불러오지 못했습니다.'),
  send: ({ no, tags, line, honest }) =>
    rpc('send_local_pick', { p_no: no, p_tags: tags, p_line: line, p_honest: honest }, '추천을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'),
  remove: (id) => rpc('remove_local_pick', { p_id: id }, '추천을 거두지 못했습니다. 잠시 후 다시 시도해 주세요.'),
  doubt: (storeId, on) => rpc('doubt_local', { p_id: storeId, p_on: on }, '의견을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'),
}
