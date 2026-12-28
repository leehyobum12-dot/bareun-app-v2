// 사장님 소식과 팔로우 (supabase/sql/owner_feed.sql)
import { rpc, toAppError } from '@/core/lib/api'
import { supabase } from '@/core/lib/supabase'
import { newId } from '@/shared/utils/id'
import { tr } from '@/core/i18n'

const photos = () => supabase.storage.from('news_photos')

export const FeedApi = {
  store: (storeId) => rpc('store_feed', { p_store: storeId }, tr('가게 소식을 불러오지 못했습니다.')),
  covers: () => rpc('store_covers', undefined, tr('사진을 불러오지 못했습니다.')),
  follow: (storeId, on) => rpc('follow_store', { p_store: storeId, p_on: on }, tr('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  mine: () => rpc('my_follows', {}, tr('팔로우한 사장님을 불러오지 못했습니다.')),
  see: () => rpc('see_follows', {}, tr('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  report: (id, reason, body) => rpc('report_store_news', { p_id: id, p_reason: reason, p_body: body }, tr('신고를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.')),

  // 사장님 화면(한국어만)
  desk: (storeId) => rpc('my_store_news', { p_store: storeId }, '올린 소식을 불러오지 못했습니다.'),
  add: (id, storeId, post) => rpc('add_store_post', { p_id: id, p_store: storeId, p_post: post }, '소식을 올리지 못했습니다. 잠시 후 다시 눌러 주세요.'),
  async addPhoto(userId, blob) {
    const path = `${userId}/${newId()}.jpg`
    const { error } = await photos().upload(path, blob, { contentType: 'image/jpeg' })
    if (error) throw toAppError(error, '사진을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.')
    return path
  },
  /** { 경로: 한 시간 동안 열리는 주소 }. 볼 수 없는 사진은 빠진다 */
  async photoUrls(paths) {
    const { data, error } = await photos().createSignedUrls(paths, 3600)
    if (error) throw toAppError(error, tr('사진을 불러오지 못했습니다.'))
    return Object.fromEntries(data.filter((p) => p.signedUrl).map((p) => [p.path, p.signedUrl]))
  },
}
