// 오늘 쉬거나 재료가 떨어졌거나 시간이 바뀐 가게: { 식당 번호: 'closed' | 'sold_out' | 'hours' }
import { useQuery } from '@tanstack/react-query'
import { RestaurantApi } from '../api/restaurant.api'

export const useOffToday = () => useQuery({ queryKey: ['store-board', 'today'], queryFn: RestaurantApi.listOffToday })
