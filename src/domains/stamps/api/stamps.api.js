import { rpc, run } from '@/core/lib/api'
import { supabase } from '@/core/lib/supabase'
import { newId } from '@/shared/utils/id'
import { tr } from '@/core/i18n'

const photoBox = () => supabase.storage.from('visit_photos')
/** 사진 주소가 살아 있는 시간(초). 본인만 받을 수 있고, 지나면 새로 받는다 */
export const PHOTO_URL_SECONDS = 3600

export const StampsApi = {
  /** 저장한 식당(kind가 붙음), 같이 고르기에 담은 식당, 다녀온 식당, 최근 기록 30개. 모양은 supabase/sql/save_kinds.sql의 my_stamps */
  mine: () => rpc('my_stamps', {}, tr('저장한 식당과 기록을 불러오지 못했습니다.')),
  /** kind: 'regular' | 'wish' | 'together' (lib/kinds.js) */
  keep: (storeId, kind, on) => rpc('keep_store', { p_store: storeId, p_kind: kind, p_on: on }, tr('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  visit: (storeId) => rpc('add_visit', { p_store: storeId }, tr('기록하지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  /** 한 달 일기. month는 그 달의 아무 날, 없으면 이번 달. 모양은 supabase/sql/diary_form.sql의 my_diary */
  diary: (month) => rpc('my_diary', month ? { p_month: month } : {}, tr('기록을 불러오지 못했어요')),
  /** 사진이 있는 일기 전부 */
  photoDiary: () => rpc('my_photo_diary', {}, tr('기록을 불러오지 못했어요')),
  writeDiary: ({ id, feeling, memo, menus }) => rpc('write_diary', { p_id: id, p_feeling: feeling, p_memo: memo, p_menus: menus }, tr('일기를 남기지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  /** 줄인 사진(JPEG)을 올리고 파일 이름을 돌려준다. 이름의 모양은 supabase/sql/diary_form.sql과 같다 */
  async addPhoto(userId, visitId, kind, photo) {
    const path = `${userId}/${visitId}_${kind}_${newId()}.jpg`
    await run(photoBox().upload(path, photo, { contentType: 'image/jpeg' }), tr('사진을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.'))
    return path
  },
  removePhotos: (paths) => run(photoBox().remove(paths), tr('사진을 지우지 못했습니다. 잠시 후 다시 시도해 주세요.')),
  /** { 파일 이름: 잠시 쓰는 주소 } */
  async photoUrls(paths) {
    const { data } = await run(photoBox().createSignedUrls(paths, PHOTO_URL_SECONDS), tr('사진을 불러오지 못했습니다.'))
    return Object.fromEntries(data.map(({ path, signedUrl }) => [path, signedUrl]))
  },
  /** 기록을 지우면 사진을 찾을 길이 없어지므로 사진부터 지운다 */
  async removeVisit(userId, id) {
    const { data } = await run(photoBox().list(userId, { search: `${id}_`, limit: 100 }), tr('지우지 못했습니다. 잠시 후 다시 시도해 주세요.'))
    const names = data.map(({ name }) => name).filter((name) => name.startsWith(`${id}_`))
    if (names.length) await StampsApi.removePhotos(names.map((name) => `${userId}/${name}`))
    return rpc('remove_visit', { p_id: id }, tr('지우지 못했습니다. 잠시 후 다시 시도해 주세요.'))
  },
}
