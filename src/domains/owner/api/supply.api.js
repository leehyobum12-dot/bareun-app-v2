// src/domains/owner/api/supply.api.js — 사장님 발주 기록, 도매 시세, 마트 가격
import { rpc } from '@/core/lib/api'

export const SupplyApi = {
  list: async (storeId) => (await rpc('my_supply_orders', { p_store: storeId }, '발주 기록을 불러오지 못했습니다.')) ?? [],
  save: ({ id, storeId, day, items }) =>
    rpc('save_supply_order', { p_id: id, p_store: storeId, p_day: day, p_items: items }, '저장하지 못했습니다. 잠시 후 다시 눌러 주세요.'),
  remove: (id) => rpc('delete_supply_order', { p_id: id }, '지우지 못했습니다. 잠시 후 다시 시도해 주세요.'),
  marketPrices: async () => (await rpc('recent_market_prices', undefined, '시세를 불러오지 못했습니다.')) ?? [],
  retailPrices: async () => (await rpc('recent_retail_prices', undefined, '마트 가격을 불러오지 못했습니다.')) ?? [],
}
