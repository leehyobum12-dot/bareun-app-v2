// 사장님 이야기 (supabase/sql/owner_talk.sql)
import { rpc } from '@/core/lib/api'

const SAVE = '저장하지 못했습니다. 잠시 후 다시 눌러 주세요.'

export const TalkApi = {
  get: (storeId) => rpc('talk_board', { p_store: storeId }, '사장님 이야기를 불러오지 못했습니다.'),
  getPost: (storeId, id) => rpc('talk_post', { p_store: storeId, p_id: id }, '글을 불러오지 못했습니다.'),
  savePerson: (storeId, data) => rpc('save_talk_person', { p_store: storeId, p_data: data }, SAVE),
  /** 'open'이면 바로 보이고 'held'면 운영자가 확인한 뒤에 보인다 */
  savePost: (id, storeId, post) => rpc('save_talk_post', { p_id: id, p_store: storeId, p_post: post }, SAVE),
  comment: (id, storeId, post, body) => rpc('save_talk_comment', { p_id: id, p_store: storeId, p_post: post, p_body: body }, SAVE),
  remove: (id) => rpc('delete_talk', { p_id: id }, '지우지 못했습니다. 잠시 후 다시 눌러 주세요.'),
  like: (storeId, id, on) => rpc('like_talk', { p_store: storeId, p_id: id, p_on: on }, SAVE),
  report: (id, storeId, { post, reason, note }) =>
    rpc('report_talk', { p_id: id, p_store: storeId, p_post: post, p_reason: reason, p_note: note }, '신고를 보내지 못했습니다. 잠시 후 다시 눌러 주세요.'),
  appeal: (id, text) => rpc('appeal_talk', { p_id: id, p_text: text }, '의견을 보내지 못했습니다. 잠시 후 다시 눌러 주세요.'),
  block: (storeId, post) => rpc('block_talk', { p_store: storeId, p_post: post }, SAVE),
  unblock: (id) => rpc('unblock_talk', { p_id: id }, SAVE),
  leave: () => rpc('leave_talk', {}, '그만두지 못했습니다. 잠시 후 다시 눌러 주세요.'),
}
