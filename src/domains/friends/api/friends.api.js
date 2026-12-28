import { rpc } from '@/core/lib/api'
import { tr } from '@/core/i18n'

const RETRY = () => tr('잠시 후 다시 시도해 주세요.')

/*
 * 모양과 규칙은 supabase/sql/friends.sql
 * 친구는 별명으로만 오간다. 상대의 회원 번호는 받지 않는다
 */
export const FriendsApi = {
  board: () => rpc('friend_board', {}, tr('친구를 불러오지 못했어요')),
  saveName: (name, agree) => rpc('save_friend_name', { p_name: name, p_agree: agree }, RETRY()),
  makeInvite: () => rpc('make_friend_invite', {}, RETRY()),
  seeInvite: (id) => rpc('see_friend_invite', { p_id: id }, RETRY()),
  joinInvite: (id) => rpc('join_friend_invite', { p_id: id }, RETRY()),
  answerInvite: (id, accept) => rpc('answer_friend_invite', { p_id: id, p_accept: accept }, RETRY()),
  end: (id) => rpc('end_friend', { p_id: id }, RETRY()),
  block: (id) => rpc('block_friend', { p_id: id }, RETRY()),
  unblock: (id) => rpc('unblock_friend', { p_id: id }, RETRY()),
  /** 최근 100개. before를 주면 그 전 100개 */
  chat: (id, before = null) => rpc('friend_chat', { p_id: id, p_before: before }, tr('메시지를 불러오지 못했어요')),
  /** text와 store 가운데 하나만. id가 같으면 두 번 보내도 한 번만 간다 */
  send: ({ id, friend, text = null, store = null }) => rpc('send_friend_message', { p_id: id, p_friend: friend, p_text: text, p_store: store }, RETRY()),
  like: (id, on) => rpc('like_friend_store', { p_id: id, p_on: on }, RETRY()),
  report: ({ id, friend, reason, note, messages }) => rpc('report_friend', { p_id: id, p_friend: friend, p_reason: reason, p_note: note, p_messages: messages }, RETRY()),
}
