// 직원, 재고, 가계부 (supabase/sql/owner_team.sql, owner_calendar.sql)
import { rpc } from '@/core/lib/api'

const SAVE = '저장하지 못했습니다. 잠시 후 다시 눌러 주세요.'
const REMOVE = '지우지 못했습니다. 잠시 후 다시 시도해 주세요.'

export const TeamApi = {
  get: (storeId) => rpc('my_store_team', { p_store: storeId }, '직원과 장부를 불러오지 못했습니다.'),
  getCalendar: (storeId) => rpc('my_store_calendar', { p_store: storeId }, '달력을 불러오지 못했습니다.'),
  saveMark: ({ staff, day, kind }) => rpc('save_owner_mark', { p_staff: staff, p_day: day, p_kind: kind }, SAVE),
  saveEvent: (storeId, { id, day, at, title }) => rpc('save_owner_event', { p_id: id, p_store: storeId, p_day: day, p_at: at || null, p_title: title }, SAVE),
  removeEvent: (id) => rpc('delete_owner_event', { p_id: id }, REMOVE),
  saveStaff: (storeId, { id, ...data }) => rpc('save_owner_staff', { p_id: id, p_store: storeId, p_data: data }, SAVE),
  removeStaff: (id) => rpc('delete_owner_staff', { p_id: id }, REMOVE),
  saveShift: ({ id, staff, day, start, end, rest }) =>
    rpc('save_owner_shift', { p_id: id, p_staff: staff, p_day: day, p_start: start, p_end: end, p_break: rest }, SAVE),
  removeShift: (id) => rpc('delete_owner_shift', { p_id: id }, REMOVE),
  savePay: ({ id, staff, month, amount, paidOn }) =>
    rpc('save_owner_pay', { p_id: id, p_staff: staff, p_month: month, p_amount: amount, p_paid: paidOn }, SAVE),
  removePay: (id) => rpc('delete_owner_pay', { p_id: id }, REMOVE),
  saveStock: (storeId, items) => rpc('save_owner_stock', { p_store: storeId, p_items: items }, SAVE),
  removeStock: (storeId, key) => rpc('delete_owner_stock', { p_store: storeId, p_key: key }, REMOVE),
  saveEntry: (storeId, { id, day, category, amount, memo = '' }) =>
    rpc('save_owner_entry', { p_id: id, p_store: storeId, p_day: day, p_category: category, p_amount: amount, p_memo: memo }, SAVE),
  removeEntry: (id) => rpc('delete_owner_entry', { p_id: id }, REMOVE),
}
