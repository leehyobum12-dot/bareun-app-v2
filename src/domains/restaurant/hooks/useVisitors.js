import { useQuery } from '@tanstack/react-query'
import { RestaurantApi } from '../api/restaurant.api'

/** 식당마다 최근 3달 동안 다녀간 회원 수 { [식당 번호]: 사람 수 }. 세 명이 안 되는 곳은 없다 (supabase/sql/store_visitors.sql) */
export const useVisitors = () => useQuery({ queryKey: ['store-visitors'], queryFn: RestaurantApi.listVisitors, staleTime: 600_000, retry: 1 })
