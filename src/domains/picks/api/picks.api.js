import { rpc } from '@/core/lib/api'
import { tr } from '@/core/i18n'

/*
 * 모양과 규칙은 supabase/sql/group_picks.sql
 * 어느 식당인지는 보내지 않는다. 몇 곳 가운데 몇 번째를 골랐는지만 오간다
 */
export const PicksApi = {
  start: (options) => rpc('start_group_pick', { p_options: options }, tr('투표를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  /** { options, until, votes: [{ name, choices, mine }] }. 없거나 끝났으면 null */
  get: (id, voter) => rpc('group_pick', { p_id: id, p_voter: voter }, tr('투표를 불러오지 못했습니다.')),
  /** choices: 1부터 세는 번호. 비우면 투표를 거둔다 */
  vote: (id, voter, choices, name) =>
    rpc('vote_group_pick', { p_id: id, p_voter: voter, p_choices: choices, p_name: name }, tr('투표하지 못했습니다. 잠시 후 다시 시도해 주세요.')),
}
