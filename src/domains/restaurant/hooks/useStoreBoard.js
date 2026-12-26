import { useQuery } from '@tanstack/react-query'
import { RestaurantApi } from '../api/restaurant.api'

/** 사장님이 알린 오늘 영업과 소식(today, news), 공공 자료의 영업시간과 가격(facts) */
export const useStoreBoard = (storeId) =>
  useQuery({ queryKey: ['store-board', storeId], queryFn: () => RestaurantApi.getBoard(storeId), staleTime: 60_000 }).data
