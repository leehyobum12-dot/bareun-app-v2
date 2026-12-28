// 가게 물건 거래 (supabase/sql/owner_market.sql)
import { rpc, toAppError } from '@/core/lib/api'
import { supabase } from '@/core/lib/supabase'
import { newId } from '@/shared/utils/id'

const SAVE = '저장하지 못했습니다. 잠시 후 다시 눌러 주세요.'
const photos = () => supabase.storage.from('market_photos')

export const MarketApi = {
  get: (storeId) => rpc('market_board', { p_store: storeId }, '가게 물건 거래를 불러오지 못했습니다.'),
  savePerson: (storeId, data) => rpc('save_market_person', { p_store: storeId, p_data: data }, SAVE),
  savePost: (id, storeId, post) => rpc('save_market_post', { p_id: id, p_store: storeId, p_post: post }, SAVE),
  endPost: (id, done) => rpc('end_market_post', { p_id: id, p_done: done }, SAVE),
  ask: (id, storeId, { post, offer = null, note }) =>
    rpc('ask_market', { p_id: id, p_store: storeId, p_post: post, p_offer: offer, p_note: note, p_agree: true }, '연락을 요청하지 못했습니다. 잠시 후 다시 눌러 주세요.'),
  answer: (id, storeId, accept) => rpc('answer_market_ask', { p_id: id, p_store: storeId, p_accept: accept, p_agree: accept }, SAVE),
  report: (id, storeId, { post, reason, note }) =>
    rpc('report_market_post', { p_id: id, p_store: storeId, p_post: post, p_reason: reason, p_note: note }, '신고를 보내지 못했습니다. 잠시 후 다시 눌러 주세요.'),
  block: (storeId, post) => rpc('block_market_owner', { p_store: storeId, p_post: post }, SAVE),
  unblock: (id) => rpc('unblock_market_owner', { p_id: id }, SAVE),

  async addPhoto(userId, blob) {
    const path = `${userId}/${newId()}.jpg`
    const { error } = await photos().upload(path, blob, { contentType: 'image/jpeg' })
    if (error) throw toAppError(error, '사진을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.')
    return path
  },
  /** { 경로: 한 시간 동안 열리는 주소 }. 볼 수 없는 사진은 빠진다 */
  async photoUrls(paths) {
    const { data, error } = await photos().createSignedUrls(paths, 3600)
    if (error) throw toAppError(error, '사진을 불러오지 못했습니다.')
    return Object.fromEntries(data.filter((p) => p.signedUrl).map((p) => [p.path, p.signedUrl]))
  },
}
