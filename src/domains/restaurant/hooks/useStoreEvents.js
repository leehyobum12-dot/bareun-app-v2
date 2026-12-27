import { useQuery } from '@tanstack/react-query'
import { RestaurantApi } from '../api/restaurant.api'

/** 그 가게의 행사 (supabase/sql/store_events.sql) */
export const useStoreEvents = (storeId) =>
  useQuery({ queryKey: ['store-board', 'events', storeId], queryFn: () => RestaurantApi.getEvents(storeId), staleTime: 60_000 }).data

/** 행사가 있는 가게: { 식당 번호: 가장 새 행사 } */
export const useEventStores = () => useQuery({ queryKey: ['store-board', 'events'], queryFn: RestaurantApi.listEvents }).data
