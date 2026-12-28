// src/domains/owner/api/desk.api.js — 오늘 영업, 소식, 챙길 날짜, 메뉴 노트 (supabase/sql/owner_desk.sql)
import { rpc } from '@/core/lib/api'

const SAVE = '저장하지 못했습니다. 잠시 후 다시 눌러 주세요.'
const REMOVE = '지우지 못했습니다. 잠시 후 다시 시도해 주세요.'

export const DeskApi = {
  get: (storeId) => rpc('my_store_desk', { p_store: storeId }, '라운지 정보를 불러오지 못했습니다.'),
  /** status를 비우면 평소대로 돌아간다 */
  setToday: (storeId, { status = null, from = null, to = null, note = null } = {}) =>
    rpc('set_store_today', { p_store: storeId, p_status: status, p_from: from, p_to: to, p_note: note }, SAVE),
  addNews: (id, storeId, body) => rpc('add_store_news', { p_id: id, p_store: storeId, p_body: body }, '올리지 못했습니다. 잠시 후 다시 눌러 주세요.'),
  removeNews: (id) => rpc('delete_store_news', { p_id: id }, REMOVE),
  getEvents: (storeId) => rpc('my_store_events', { p_store: storeId }, '행사를 불러오지 못했습니다.'),
  addEvent: (id, storeId, event) => rpc('add_store_event', { p_id: id, p_store: storeId, p_event: event }, '올리지 못했습니다. 잠시 후 다시 눌러 주세요.'),
  removeEvent: (id) => rpc('delete_store_event', { p_id: id }, REMOVE),
  saveDate: (storeId, { id, kind, title, due, every }) =>
    rpc('save_owner_date', { p_id: id, p_store: storeId, p_kind: kind, p_title: title, p_due: due, p_every: every }, SAVE),
  /** 다음 날짜를 돌려준다. 반복하지 않는 것은 null */
  finishDate: ({ id, due }) => rpc('finish_owner_date', { p_id: id, p_due: due }, SAVE),
  removeDate: (id) => rpc('delete_owner_date', { p_id: id }, REMOVE),
  saveMenu: (storeId, { id, name, price, servings, extra, items, memo }) =>
    rpc('save_menu_note', { p_id: id, p_store: storeId, p_name: name, p_price: price, p_servings: servings, p_extra: extra, p_items: items, p_memo: memo }, SAVE),
  removeMenu: (id) => rpc('delete_menu_note', { p_id: id }, REMOVE),
}
